-- Raites programados (entrega 3): publicar, pedir lugar, responder y cancelar.
-- Spec: docs/specs/2026-12-23-raites-programados.md
-- Usa university_verifications (20261223000029) y adult_confirmations (20261223000030).
--
-- Toda escritura pasa por funciones que devuelven jsonb con `status`; la app traduce cada status a su texto.
-- El filtro de contenido es la excepción: sigue lanzando P0001 con hint 'objectionable_content'.
-- Orden de los bloqueos: primero la fila de raites y después sus raite_seats, para que dos operaciones a la
-- vez esperen en vez de aceptar gente de más.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
-- raites está vacía y ninguna versión de la app la usa.
alter table public.raites
  add column university text not null,
  add column status text not null default 'active' check (status in ('active', 'cancelled')),
  add column departure_tz text not null,
  -- Lugares aceptados. La mantiene un trigger: quien busca raite no puede leer las solicitudes de otros.
  add column seats_taken smallint not null default 0,
  add constraint raites_seats_taken_check check (seats_taken between 0 and seats),
  add constraint raites_origin_check check (char_length(btrim(origin)) between 1 and 80),
  add constraint raites_destination_check check (char_length(btrim(destination)) between 1 and 80),
  add constraint raites_notes_check check (char_length(notes) <= 500);
create index raites_university_departs_at_idx on public.raites (university, departs_at) where status = 'active';

create table public.raite_seats (
  raite_id uuid not null references public.raites (id) on delete cascade,
  passenger_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (raite_id, passenger_id)
);
create index raite_seats_passenger_id_idx on public.raite_seats (passenger_id);
alter table public.raite_seats enable row level security;

-- ---------------------------------------------------------------------------
-- Quién ve qué
-- ---------------------------------------------------------------------------
-- security definer: las políticas de raites y raite_seats se consultan una a la otra y sin esto serían recursivas.
-- Solo responden sobre quien pregunta.
create function private.my_university()
returns text language sql stable security definer set search_path = ''
as $$ select university from public.university_verifications where user_id = (select auth.uid()) $$;
create function private.has_raite_seat(p_raite_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.raite_seats where raite_id = p_raite_id and passenger_id = (select auth.uid())) $$;
create function private.is_raite_driver(p_raite_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.raites where id = p_raite_id and driver_id = (select auth.uid())) $$;
revoke all on function private.my_university(), private.has_raite_seat(uuid), private.is_raite_driver(uuid)
  from public, anon, authenticated;
grant execute on function private.my_university(), private.has_raite_seat(uuid), private.is_raite_driver(uuid)
  to authenticated;

drop policy "raites_select" on public.raites;
drop policy "raites_insert_own" on public.raites;
drop policy "raites_update_own" on public.raites;
drop policy "raites_delete_own_or_admin" on public.raites;
-- Quien no participa solo ve los activos que aún no salen: el historial de viajes de otra persona no se muestra.
create policy "raites_select" on public.raites for select to authenticated using (
  driver_id = (select auth.uid())
  or (select private.is_admin())
  or (
    not private.is_blocked_pair((select auth.uid()), driver_id)
    and (
      private.has_raite_seat(id)
      or (status = 'active' and departs_at > now() and university = (select private.my_university()))
    )
  )
);
create policy "raites_delete_admin" on public.raites for delete to authenticated using ((select private.is_admin()));
create policy "raite_seats_select" on public.raite_seats for select to authenticated using (
  passenger_id = (select auth.uid())
  or (private.is_raite_driver(raite_id) and not private.is_blocked_pair((select auth.uid()), passenger_id))
);
revoke all on public.raites, public.raite_seats from anon, authenticated;
grant select, delete on public.raites to authenticated;
grant select on public.raite_seats to authenticated;

-- ---------------------------------------------------------------------------
-- Lugares ocupados
-- ---------------------------------------------------------------------------
create function private.count_raite_seat()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_delta int := 0;
begin
  if tg_op <> 'INSERT' and old.status = 'accepted' then v_delta := v_delta - 1; end if;
  if tg_op <> 'DELETE' and new.status = 'accepted' then v_delta := v_delta + 1; end if;
  if v_delta <> 0 then
    update public.raites set seats_taken = seats_taken + v_delta where id = coalesce(new.raite_id, old.raite_id);
  end if;
  return null;
end;
$$;
create trigger raite_seats_count after insert or delete or update of status on public.raite_seats
  for each row execute function private.count_raite_seat();

-- ---------------------------------------------------------------------------
-- Avisos (cada notificación encola su push con el trigger que ya existe)
-- ---------------------------------------------------------------------------
-- p_from null = aviso del sistema: se guarda a nombre de quien lo recibe, porque from_user_id es obligatorio y
-- se borra en cascada. Así van todas las cancelaciones: quien cancela puede borrar su cuenta después, y el otro
-- no debe perder el aviso de que se quedó sin viaje. Por eso su texto no lleva el nombre de quien canceló.
create function private.notify_raite(p_to uuid, p_from uuid, p_type text, p_raite_id uuid, p_text text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
  select p_to, coalesce(p_from, p_to), p_type, p_raite_id::text, p_text
   where exists (select 1 from public.profiles where id = p_to);
$$;
create function private.display_name(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$ select coalesce((select nullif(btrim(name), '') from public.profiles where id = p_user_id), 'Alguien') $$;

-- Un turno por cuenta para publicar, pedir lugar, bloquear y borrar la cuenta. Se pide antes que cualquier fila: al
-- borrar una cuenta no se ven los raites o lugares que esa misma persona esté creando en ese instante.
create function private.lock_raite_user(p_user_id uuid)
returns void language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('raite_user:' || p_user_id::text, 0)) $$;

-- ---------------------------------------------------------------------------
-- Publicar. status: ok (con id) | not_verified | adult_required | invalid_text | invalid_seats |
--   invalid_departure | invalid_timezone | too_many_active
-- ---------------------------------------------------------------------------
create function public.publish_raite(
  p_origin text, p_destination text, p_departs_at timestamptz, p_departure_tz text, p_seats int, p_notes text default ''
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_university text := private.my_university();
  v_origin text := btrim(regexp_replace(p_origin, '[\s\u115F\u1160\u3164\uFFA0]+', ' ', 'g'));
  v_destination text := btrim(regexp_replace(p_destination, '[\s\u115F\u1160\u3164\uFFA0]+', ' ', 'g'));
  v_id uuid;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  if v_university is null then return jsonb_build_object('status', 'not_verified'); end if;
  if not exists (select 1 from public.adult_confirmations where user_id = v_uid) then
    return jsonb_build_object('status', 'adult_required');
  end if;
  -- Al menos una letra o número: un espacio de ancho cero se vería como un raite sin destino. Los rellenos del
  -- coreano (U+115F y similares) cuentan como letras, por eso se quitan arriba.
  if coalesce(v_origin, '') !~ '[[:alnum:]]' or char_length(v_origin) > 80
    or coalesce(v_destination, '') !~ '[[:alnum:]]' or char_length(v_destination) > 80
    or char_length(btrim(coalesce(p_notes, ''))) > 500 then
    return jsonb_build_object('status', 'invalid_text');
  end if;
  if p_seats is null or p_seats not between 1 and 8 then return jsonb_build_object('status', 'invalid_seats'); end if;
  if p_departs_at is null or p_departs_at <= now() or p_departs_at > now() + interval '30 days' then
    return jsonb_build_object('status', 'invalid_departure');
  end if;
  -- Solo America/*: el catálogo de Postgres trae nombres como «Factory» que un teléfono no puede interpretar.
  if p_departure_tz is null or p_departure_tz not like 'America/%'
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_departure_tz) then
    return jsonb_build_object('status', 'invalid_timezone');
  end if;

  -- Dos publicaciones a la vez no deben pasar las dos con 4 activos.
  perform private.lock_raite_user(v_uid);
  if (select count(*) from public.raites where driver_id = v_uid and status = 'active' and departs_at > now()) >= 5 then
    return jsonb_build_object('status', 'too_many_active');
  end if;

  insert into public.raites (driver_id, university, origin, destination, departs_at, departure_tz, seats, notes)
  values (v_uid, v_university, v_origin, v_destination, p_departs_at, p_departure_tz, p_seats,
          btrim(coalesce(p_notes, '')))
  returning id into v_id;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pedir lugar. status: ok | not_verified | adult_required | not_found | own_raite | already_requested |
--   cancelled | departed | full
-- not_found también cubre otra universidad y bloqueos, para no revelar que el raite existe.
-- ---------------------------------------------------------------------------
create function public.request_raite_seat(p_raite_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_university text := private.my_university();
  v_raite public.raites;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  if v_university is null then return jsonb_build_object('status', 'not_verified'); end if;
  if not exists (select 1 from public.adult_confirmations where user_id = v_uid) then
    return jsonb_build_object('status', 'adult_required');
  end if;
  perform private.lock_raite_user(v_uid);
  select * into v_raite from public.raites where id = p_raite_id for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_raite.driver_id = v_uid then return jsonb_build_object('status', 'own_raite'); end if;
  if v_raite.university <> v_university or private.is_blocked_pair(v_uid, v_raite.driver_id) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (select 1 from public.raite_seats where raite_id = p_raite_id and passenger_id = v_uid) then
    return jsonb_build_object('status', 'already_requested');
  end if;
  if v_raite.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_raite.departs_at <= now() then return jsonb_build_object('status', 'departed'); end if;
  if v_raite.seats_taken >= v_raite.seats then return jsonb_build_object('status', 'full'); end if;

  insert into public.raite_seats (raite_id, passenger_id) values (p_raite_id, v_uid);
  perform private.notify_raite(v_raite.driver_id, v_uid, 'raite_seat_requested', p_raite_id,
    private.display_name(v_uid) || ' pidió un lugar en tu raite a ' || v_raite.destination);
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Aceptar o rechazar (conductor). status: ok | not_found | not_pending | cancelled | departed | full
-- ---------------------------------------------------------------------------
create function public.respond_raite_seat(p_raite_id uuid, p_passenger_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_raite public.raites;
  v_seat_status text;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  if p_accept is null then raise exception 'Falta la respuesta' using errcode = '22004'; end if;
  select * into v_raite from public.raites where id = p_raite_id and driver_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_raite.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_raite.departs_at <= now() then return jsonb_build_object('status', 'departed'); end if;
  select status into v_seat_status from public.raite_seats
   where raite_id = p_raite_id and passenger_id = p_passenger_id for update;
  if not found or private.is_blocked_pair(v_uid, p_passenger_id) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_seat_status <> 'pending' then return jsonb_build_object('status', 'not_pending'); end if;
  if p_accept and v_raite.seats_taken >= v_raite.seats then return jsonb_build_object('status', 'full'); end if;

  update public.raite_seats set status = case when p_accept then 'accepted' else 'rejected' end, updated_at = now()
   where raite_id = p_raite_id and passenger_id = p_passenger_id;
  if p_accept then
    perform private.notify_raite(p_passenger_id, v_uid, 'raite_seat_accepted', p_raite_id,
      private.display_name(v_uid) || ' te dio un lugar en su raite a ' || v_raite.destination);
  else
    perform private.notify_raite(p_passenger_id, v_uid, 'raite_seat_rejected', p_raite_id,
      private.display_name(v_uid) || ' no pudo darte lugar en su raite a ' || v_raite.destination);
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelar mi lugar (pasajero). status: ok | not_found | not_active | cancelled | departed
-- ---------------------------------------------------------------------------
create function public.cancel_raite_seat(p_raite_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_raite public.raites;
  v_seat_status text;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_raite from public.raites where id = p_raite_id for update;
  select status into v_seat_status from public.raite_seats
   where raite_id = p_raite_id and passenger_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_raite.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_raite.departs_at <= now() then return jsonb_build_object('status', 'departed'); end if;
  if v_seat_status not in ('pending', 'accepted') then return jsonb_build_object('status', 'not_active'); end if;

  update public.raite_seats set status = 'cancelled', updated_at = now()
   where raite_id = p_raite_id and passenger_id = v_uid;
  if v_seat_status = 'accepted' then
    perform private.notify_raite(v_raite.driver_id, null, 'raite_seat_cancelled', p_raite_id,
      'Se liberó un lugar en tu raite a ' || v_raite.destination);
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelar el raite (conductor). status: ok | not_found | cancelled | departed
-- ---------------------------------------------------------------------------
create function public.cancel_raite(p_raite_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_raite public.raites;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_raite from public.raites where id = p_raite_id and driver_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_raite.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_raite.departs_at <= now() then return jsonb_build_object('status', 'departed'); end if;

  perform private.notify_raite(s.passenger_id, null, 'raite_trip_cancelled', p_raite_id,
      'Se canceló el raite a ' || v_raite.destination || ' en el que tenías lugar')
     from public.raite_seats s where s.raite_id = p_raite_id and s.status = 'accepted';
  update public.raites set status = 'cancelled' where id = p_raite_id;
  update public.raite_seats set status = 'cancelled', updated_at = now()
   where raite_id = p_raite_id and status in ('pending', 'accepted');
  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function public.publish_raite(text, text, timestamptz, text, int, text), public.request_raite_seat(uuid),
  public.respond_raite_seat(uuid, uuid, boolean), public.cancel_raite_seat(uuid), public.cancel_raite(uuid)
  from public, anon;
grant execute on function public.publish_raite(text, text, timestamptz, text, int, text), public.request_raite_seat(uuid),
  public.respond_raite_seat(uuid, uuid, boolean), public.cancel_raite_seat(uuid), public.cancel_raite(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Raite borrado: por un admin o porque el conductor borró su cuenta
-- ---------------------------------------------------------------------------
create function private.on_raite_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'active' and old.departs_at > now() then
    perform private.notify_raite(s.passenger_id, null, 'raite_trip_cancelled', old.id,
        'Se canceló el raite a ' || old.destination || ' en el que tenías lugar')
       from public.raite_seats s where s.raite_id = old.id and s.status = 'accepted';
  end if;
  return old;
end;
$$;
create trigger raites_notify_delete before delete on public.raites
  for each row execute function private.on_raite_delete();

-- Un pasajero aceptado borró su cuenta. Si lo que se borró fue el raite, ya no hay fila y no se avisa.
create function private.on_raite_seat_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'accepted' then
    perform private.notify_raite(r.driver_id, null, 'raite_seat_cancelled', r.id,
        'Se liberó un lugar en tu raite a ' || r.destination)
       from public.raites r where r.id = old.raite_id and r.status = 'active' and r.departs_at > now();
  end if;
  return null;
end;
$$;
create trigger raite_seats_notify_delete after delete on public.raite_seats
  for each row execute function private.on_raite_seat_delete();

-- ---------------------------------------------------------------------------
-- Bloqueo: cancela los lugares futuros entre los dos
-- ---------------------------------------------------------------------------
-- A quien fue bloqueado se le avisa que ya no tiene viaje (o pasajero), con el mismo texto que un borrado.
-- Es before para tomar los raites antes que los perfiles (llaves foráneas de blocks), igual que al borrar cuentas.
create function private.cancel_seats_on_block()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_seat record;
begin
  perform private.lock_raite_user(new.blocker_id);
  -- Se bloquean los raites de ambos, tengan o no solicitud, para esperar a una que se esté creando ahora mismo.
  perform 1 from public.raites
    where driver_id in (new.blocker_id, new.blocked_id) and status = 'active' and departs_at > now()
    order by id for update;
  for v_seat in
    select s.raite_id, s.passenger_id, s.status, r.driver_id, r.destination
      from public.raite_seats s join public.raites r on r.id = s.raite_id
     where r.status = 'active' and r.departs_at > now() and s.status in ('pending', 'accepted')
       and ((r.driver_id = new.blocker_id and s.passenger_id = new.blocked_id)
         or (r.driver_id = new.blocked_id and s.passenger_id = new.blocker_id))
  loop
    update public.raite_seats set status = 'cancelled', updated_at = now()
     where raite_id = v_seat.raite_id and passenger_id = v_seat.passenger_id;
    if v_seat.status = 'accepted' then
      if v_seat.driver_id = new.blocked_id then
        perform private.notify_raite(new.blocked_id, null, 'raite_seat_cancelled', v_seat.raite_id,
          'Se liberó un lugar en tu raite a ' || v_seat.destination);
      else
        perform private.notify_raite(new.blocked_id, null, 'raite_trip_cancelled', v_seat.raite_id,
          'Se canceló el raite a ' || v_seat.destination || ' en el que tenías lugar');
      end if;
    end if;
  end loop;
  return new;
end;
$$;
create trigger blocks_cancel_raite_seats before insert on public.blocks
  for each row execute function private.cancel_seats_on_block();

-- ---------------------------------------------------------------------------
-- Borrar una cuenta: toma primero los raites, como las demás operaciones
-- ---------------------------------------------------------------------------
-- La cascada va al revés (perfil, lugar, raite) y se interbloquearía con quien esté aceptando o cancelando. Va en
-- auth.users porque un trigger en profiles ya corre con el perfil tomado, y los avisos esperan a ese perfil.
create function private.lock_raites_on_user_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_raite_user(old.id);
  perform 1 from public.raites r
    where r.driver_id = old.id
       or exists (select 1 from public.raite_seats s where s.raite_id = r.id and s.passenger_id = old.id)
    order by r.id for update;
  return old;
end;
$$;
create trigger on_auth_user_delete_lock_raites before delete on auth.users
  for each row execute function private.lock_raites_on_user_delete();

revoke all on function private.count_raite_seat(), private.notify_raite(uuid, uuid, text, uuid, text),
  private.display_name(uuid), private.on_raite_delete(), private.on_raite_seat_delete(), private.cancel_seats_on_block(),
  private.lock_raites_on_user_delete(), private.lock_raite_user(uuid)
  from public, anon, authenticated;
