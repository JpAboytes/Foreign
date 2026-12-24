-- Eventos y planes (entrega 2): publicar, confirmar, chat grupal, avisos y reportes.
-- Spec: docs/specs/2026-12-23-eventos-y-planes.md
-- Usa campuses (20261223000028), adult_confirmations e is_registered (20261223000030) y display_name (20261223000031).
--
-- Los planes y las confirmaciones solo se escriben con funciones que devuelven jsonb con `status`; la app traduce cada
-- status a su texto. El filtro de contenido es la excepción: lanza P0001 con hint 'objectionable_content'.
-- Los mensajes sí se insertan directo en la tabla, con RLS, igual que en el chat de dos personas.
-- Orden de los candados: turno de la cuenta, luego la fila de plans y al final plan_attendees.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id) on delete cascade,
  -- Campus de quien organiza al publicar. Null solo en planes para amigos de alguien sin campus.
  campus_id uuid references public.campuses (id),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  category text not null check (category in ('food', 'study', 'sport', 'party', 'outing', 'other')),
  place text not null check (char_length(btrim(place)) between 1 and 120),
  starts_at timestamptz not null,
  starts_tz text not null,
  details text not null default '' check (char_length(details) <= 500),
  -- Cuenta a quien organiza, igual que attendee_count.
  capacity smallint not null check (capacity between 2 and 30),
  -- La mantiene un trigger: quien no ha confirmado no puede leer la lista.
  attendee_count smallint not null default 0,
  visibility text not null default 'campus' check (visibility in ('campus', 'friends')),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  -- Cuándo se fijó la hora actual: con menos de una hora de anticipación no hay recordatorio.
  time_set_at timestamptz not null default now(),
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint plans_attendee_count_check check (attendee_count between 0 and capacity),
  constraint plans_campus_check check (visibility = 'friends' or campus_id is not null)
);
create index plans_campus_starts_at_idx on public.plans (campus_id, starts_at) where status = 'active';
create index plans_starts_at_idx on public.plans (starts_at) where status = 'active';
create index plans_organizer_id_idx on public.plans (organizer_id);
alter table public.plans enable row level security;

-- Quien organiza también tiene su fila.
create table public.plan_attendees (
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'going' check (status in ('going', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default clock_timestamp(),
  -- Ya se le avisó de mensajes que aún no abre: no se le avisa otra vez.
  chat_notified boolean not null default false,
  primary key (plan_id, user_id)
);
create index plan_attendees_user_id_idx on public.plan_attendees (user_id);
alter table public.plan_attendees enable row level security;

create table public.plan_messages (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  -- La app no lo manda: sale de la sesión.
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index plan_messages_plan_created_idx on public.plan_messages (plan_id, created_at);
create index plan_messages_sender_id_idx on public.plan_messages (sender_id);
alter table public.plan_messages enable row level security;

create trigger content_filter_check before insert or update of title, place, details on public.plans
  for each row execute function private.reject_objectionable_content('title', 'place', 'details');
create trigger content_filter_check before insert or update of text on public.plan_messages
  for each row execute function private.reject_objectionable_content('text');

-- ---------------------------------------------------------------------------
-- Quién ve qué
-- ---------------------------------------------------------------------------
-- security definer: las políticas de las tres tablas se consultan entre sí y sin esto serían recursivas.
-- Solo responden sobre quien pregunta.
create function private.my_campus()
returns uuid language sql stable security definer set search_path = ''
as $$ select campus_id from public.profiles where id = (select auth.uid()) $$;
create function private.is_friend(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester_id = (select auth.uid()) and f.addressee_id = p_user_id)
         or (f.addressee_id = (select auth.uid()) and f.requester_id = p_user_id))
  );
$$;
create function private.is_going_to_plan(p_plan_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.plan_attendees
                  where plan_id = p_plan_id and user_id = (select auth.uid()) and status = 'going')
$$;
-- ¿El plan le toca a quien pregunta, por campus o por amistad? No revisa hora ni estado.
create function private.is_plan_audience(p_organizer_id uuid, p_campus_id uuid, p_visibility text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_registered()
     and not private.is_blocked_pair((select auth.uid()), p_organizer_id)
     and case p_visibility
           when 'campus' then coalesce(p_campus_id = private.my_campus(), false)
           else private.is_friend(p_organizer_id)
         end;
$$;
-- Un admin solo entra a lo que tiene un reporte abierto.
create function private.is_plan_reported(p_plan_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin() and exists (
    select 1 from public.reports r
     where r.status = 'open'
       and ((r.target_type = 'plan' and lower(r.target_id) = p_plan_id::text)
         or (r.target_type = 'plan_message' and exists (
              select 1 from public.plan_messages m where m.plan_id = p_plan_id and m.id::text = lower(r.target_id))))
  );
$$;
create function private.is_plan_message_reported(p_message_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin() and exists (
    select 1 from public.reports r
     where r.status = 'open' and r.target_type = 'plan_message' and lower(r.target_id) = p_message_id::text
  );
$$;
create function private.is_plan_chat_open(p_plan_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.plans where id = p_plan_id and starts_at + interval '24 hours' > now()) $$;

-- Quien no va solo ve los activos que aún no empiezan: a qué fue otra persona no se muestra.
create policy "plans_select" on public.plans for select to authenticated using (
  organizer_id = (select auth.uid())
  or private.is_going_to_plan(id)
  or (status = 'active' and starts_at > now() and private.is_plan_audience(organizer_id, campus_id, visibility))
  or ((select private.is_admin()) and private.is_plan_reported(id))
);
create policy "plans_delete_admin" on public.plans for delete to authenticated using ((select private.is_admin()));

-- Los confirmados ven la lista; los demás, solo a sus amigos en planes que pueden ver (la subconsulta pasa por
-- plans_select). Quien se salió o fue sacado solo ve su propia fila.
create policy "plan_attendees_select" on public.plan_attendees for select to authenticated using (
  user_id = (select auth.uid())
  or (
    status = 'going'
    and not private.is_blocked_pair((select auth.uid()), user_id)
    and (
      private.is_going_to_plan(plan_id)
      or (private.is_friend(user_id) and private.is_registered()
          and exists (select 1 from public.plans p where p.id = plan_id
                        and private.is_plan_audience(p.organizer_id, p.campus_id, p.visibility)))
    )
  )
);

create policy "plan_messages_select" on public.plan_messages for select to authenticated using (
  (private.is_going_to_plan(plan_id) and not private.is_blocked_pair((select auth.uid()), sender_id))
  or ((select private.is_admin()) and private.is_plan_message_reported(id))
);
create policy "plan_messages_insert_going" on public.plan_messages for insert to authenticated with check (
  sender_id = (select auth.uid()) and private.is_going_to_plan(plan_id) and private.is_plan_chat_open(plan_id)
);
create policy "plan_messages_delete_admin" on public.plan_messages for delete to authenticated
  using ((select private.is_admin()));

revoke all on public.plans, public.plan_attendees, public.plan_messages from anon, authenticated;
grant select, delete on public.plans to authenticated;
-- Sin last_read_at ni chat_notified: nadie ve quién ha leído el chat. Los no leídos salen de my_plan_chats().
grant select (plan_id, user_id, status, joined_at) on public.plan_attendees to authenticated;
grant select, delete, insert (plan_id, text) on public.plan_messages to authenticated;

alter publication supabase_realtime add table public.plan_messages;

-- ---------------------------------------------------------------------------
-- Cuántos van
-- ---------------------------------------------------------------------------
create function private.count_plan_attendee()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_delta int := 0;
begin
  if tg_op <> 'INSERT' and old.status = 'going' then v_delta := v_delta - 1; end if;
  if tg_op <> 'DELETE' and new.status = 'going' then v_delta := v_delta + 1; end if;
  if v_delta <> 0 then
    update public.plans set attendee_count = attendee_count + v_delta where id = coalesce(new.plan_id, old.plan_id);
  end if;
  return null;
end;
$$;
create trigger plan_attendees_count after insert or delete or update of status on public.plan_attendees
  for each row execute function private.count_plan_attendee();

-- ---------------------------------------------------------------------------
-- Piezas de las funciones
-- ---------------------------------------------------------------------------
-- p_from null = aviso del sistema, a nombre de quien lo recibe (ver private.notify_raite). Así van la cancelación, el
-- cambio de hora o lugar y el recordatorio: si quien organiza borra su cuenta, nadie pierde el aviso.
create function private.notify_plan(p_to uuid, p_from uuid, p_type text, p_plan_id uuid, p_text text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
  select p_to, coalesce(p_from, p_to), p_type, p_plan_id::text, p_text
   where exists (select 1 from public.profiles where id = p_to);
exception when foreign_key_violation then
  -- Esa persona está borrando su cuenta en este momento: se queda sin aviso, pero lo demás sigue.
  null;
end;
$$;
-- Un turno por cuenta para publicar, confirmar, bloquear y borrar la cuenta.
create function private.lock_plan_user(p_user_id uuid)
returns void language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('plan_user:' || p_user_id::text, 0)) $$;
-- En una línea, sin rellenos invisibles (ver publish_raite) ni controles de dirección de texto (ver clean_profile_name).
create function private.clean_plan_line(p_text text)
returns text language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(coalesce(p_text, ''), '[\s[:cntrl:]\u115F\u1160\u3164\uFFA0\u2028-\u202E\u2066-\u2069]+', ' ', 'g')) $$;
create function private.clean_plan_details(p_text text)
returns text language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(coalesce(p_text, ''), '[\u202A-\u202E\u2066-\u2069]', '', 'g')) $$;

-- Revisa lo que escribió quien organiza. Null = todo bien. Los textos llegan limpios.
-- Los 14 días son de calendario en la zona del plan: el último día se puede elegir cualquier hora.
create function private.plan_input_error(
  p_title text, p_category text, p_place text, p_starts_at timestamptz, p_tz text, p_details text, p_capacity int,
  p_visibility text
)
returns text language plpgsql stable set search_path = ''
as $$
begin
  if p_title !~ '[[:alnum:]]' or char_length(p_title) > 80 then return 'invalid_title'; end if;
  if p_category is null or p_category not in ('food', 'study', 'sport', 'party', 'outing', 'other') then
    return 'invalid_category';
  end if;
  if p_place !~ '[[:alnum:]]' or char_length(p_place) > 120 then return 'invalid_place'; end if;
  if char_length(p_details) > 500 then return 'invalid_details'; end if;
  if p_tz is null or p_tz not like 'America/%'
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    return 'invalid_timezone';
  end if;
  if p_starts_at is null or p_starts_at <= now() then return 'past_time'; end if;
  if (p_starts_at at time zone p_tz)::date > (now() at time zone p_tz)::date + 14 then return 'too_far'; end if;
  if p_capacity is null or p_capacity not between 2 and 30 then return 'invalid_capacity'; end if;
  if p_visibility is null or p_visibility not in ('campus', 'friends') then return 'invalid_visibility'; end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Publicar. status: ok (con id) | adult_required | invalid_title | invalid_category | invalid_place | invalid_details |
--   invalid_timezone | past_time | too_far | invalid_capacity | invalid_visibility | campus_required | too_many_active
-- ---------------------------------------------------------------------------
create function public.publish_plan(
  p_title text, p_category text, p_place text, p_starts_at timestamptz, p_starts_tz text, p_capacity int,
  p_visibility text default 'campus', p_details text default ''
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := private.clean_plan_line(p_title);
  v_place text := private.clean_plan_line(p_place);
  v_details text := private.clean_plan_details(p_details);
  v_campus uuid;
  v_error text;
  v_id uuid;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  if not exists (select 1 from public.adult_confirmations where user_id = v_uid) then
    return jsonb_build_object('status', 'adult_required');
  end if;
  v_error := private.plan_input_error(v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility);
  if v_error is not null then return jsonb_build_object('status', v_error); end if;
  v_campus := private.my_campus();
  if p_visibility = 'campus' and v_campus is null then return jsonb_build_object('status', 'campus_required'); end if;

  -- Dos publicaciones a la vez no deben pasar las dos con 2 activos.
  perform private.lock_plan_user(v_uid);
  if (select count(*) from public.plans where organizer_id = v_uid and status = 'active' and starts_at > now()) >= 3 then
    return jsonb_build_object('status', 'too_many_active');
  end if;

  insert into public.plans (organizer_id, campus_id, title, category, place, starts_at, starts_tz, details, capacity, visibility)
  values (v_uid, v_campus, v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility)
  returning id into v_id;
  insert into public.plan_attendees (plan_id, user_id) values (v_id, v_uid);

  -- Solo a los amigos que pueden ver el plan, y máximo 3 al día por amigo: publicar y cancelar muchas veces no es spam.
  perform private.notify_plan(p.id, v_uid, 'plan_created', v_id, private.display_name(v_uid) || ' armó un plan: ' || v_title)
     from public.profiles p
    where p.id in (
            select case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
              from public.friendships f
             where f.status = 'accepted' and v_uid in (f.requester_id, f.addressee_id))
      and (p_visibility = 'friends' or p.campus_id = v_campus)
      and not private.is_blocked_pair(v_uid, p.id)
      and (select count(*) from public.notifications n
            where n.user_id = p.id and n.from_user_id = v_uid and n.type = 'plan_created'
              and n.created_at > now() - interval '24 hours') < 3;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Editar (organizador). status: los de publicar, sin adult_required ni too_many_active, más
--   not_found | cancelled | started | capacity_too_low
-- ---------------------------------------------------------------------------
create function public.update_plan(
  p_plan_id uuid, p_title text, p_category text, p_place text, p_starts_at timestamptz, p_starts_tz text, p_capacity int,
  p_visibility text, p_details text default ''
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := private.clean_plan_line(p_title);
  v_place text := private.clean_plan_line(p_place);
  v_details text := private.clean_plan_details(p_details);
  v_plan public.plans;
  v_campus uuid;
  v_error text;
  v_new_time boolean;
  v_new_place boolean;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_plan from public.plans where id = p_plan_id and organizer_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_plan.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_plan.starts_at <= now() then return jsonb_build_object('status', 'started'); end if;
  v_error := private.plan_input_error(v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility);
  if v_error is not null then return jsonb_build_object('status', v_error); end if;
  if p_capacity < v_plan.attendee_count then return jsonb_build_object('status', 'capacity_too_low'); end if;
  -- El campus solo cambia al abrir al campus un plan que era para amigos.
  v_campus := case when p_visibility = 'campus' and v_plan.visibility = 'friends' then private.my_campus() else v_plan.campus_id end;
  if p_visibility = 'campus' and v_campus is null then return jsonb_build_object('status', 'campus_required'); end if;

  v_new_time := p_starts_at <> v_plan.starts_at;
  v_new_place := v_place <> v_plan.place;
  update public.plans
     set title = v_title, category = p_category, place = v_place, starts_at = p_starts_at, starts_tz = p_starts_tz,
         details = v_details, capacity = p_capacity, visibility = p_visibility, campus_id = v_campus,
         time_set_at = case when v_new_time then now() else time_set_at end,
         reminded_at = case when v_new_time then null else reminded_at end
   where id = p_plan_id;
  if v_new_time or v_new_place then
    perform private.notify_plan(a.user_id, null, 'plan_updated', p_plan_id,
        case when v_new_time and v_new_place then 'Cambiaron la hora y el lugar de '
             when v_new_time then 'Cambió la hora de '
             else 'Cambió el lugar de ' end || v_title)
       from public.plan_attendees a where a.plan_id = p_plan_id and a.status = 'going' and a.user_id <> v_uid;
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelar (organizador). status: ok | not_found | cancelled | started
-- ---------------------------------------------------------------------------
create function private.notify_plan_cancelled(p_plan_id uuid, p_organizer_id uuid, p_title text)
returns void language sql security definer set search_path = ''
as $$
  select private.notify_plan(a.user_id, null, 'plan_cancelled', p_plan_id, 'Se canceló el plan ' || p_title)
    from public.plan_attendees a
   where a.plan_id = p_plan_id and a.status = 'going' and a.user_id <> p_organizer_id;
$$;
create function public.cancel_plan(p_plan_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.plans;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_plan from public.plans where id = p_plan_id and organizer_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_plan.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_plan.starts_at <= now() then return jsonb_build_object('status', 'started'); end if;
  update public.plans set status = 'cancelled' where id = p_plan_id;
  perform private.notify_plan_cancelled(p_plan_id, v_uid, v_plan.title);
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- «Yo jalo». status: ok | adult_required | not_found | already_going | removed | cancelled | started | full |
--   blocked_attendee
-- not_found también cubre otro campus, no ser amigo y bloqueos, para no revelar que el plan existe.
-- blocked_attendee: va alguien que quien confirma bloqueó. La app avisa sin decir quién y, si acepta, vuelve a llamar
-- con p_accept_blocked. A quien fue bloqueado no se le dice nada.
-- ---------------------------------------------------------------------------
create function public.join_plan(p_plan_id uuid, p_accept_blocked boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.plans;
  v_status text;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  if not exists (select 1 from public.adult_confirmations where user_id = v_uid) then
    return jsonb_build_object('status', 'adult_required');
  end if;
  perform private.lock_plan_user(v_uid);
  select * into v_plan from public.plans where id = p_plan_id for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  select status into v_status from public.plan_attendees where plan_id = p_plan_id and user_id = v_uid;
  if v_status = 'going' then return jsonb_build_object('status', 'already_going'); end if;
  if not private.is_plan_audience(v_plan.organizer_id, v_plan.campus_id, v_plan.visibility) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_status = 'removed' then return jsonb_build_object('status', 'removed'); end if;
  if v_plan.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_plan.starts_at <= now() then return jsonb_build_object('status', 'started'); end if;
  if v_plan.attendee_count >= v_plan.capacity then return jsonb_build_object('status', 'full'); end if;
  if not coalesce(p_accept_blocked, false) and exists (
    select 1 from public.plan_attendees a
      join public.blocks b on b.blocked_id = a.user_id and b.blocker_id = v_uid
     where a.plan_id = p_plan_id and a.status = 'going'
  ) then
    return jsonb_build_object('status', 'blocked_attendee');
  end if;

  insert into public.plan_attendees (plan_id, user_id) values (p_plan_id, v_uid)
  on conflict (plan_id, user_id) do update
    set status = 'going', joined_at = now(), last_read_at = clock_timestamp(), chat_notified = false;
  -- Entrar y salir varias veces no llena de avisos a quien organiza.
  if not exists (select 1 from public.notifications n
                  where n.user_id = v_plan.organizer_id and n.from_user_id = v_uid and n.type = 'plan_joined'
                    and n.content_id = p_plan_id::text and not n.read) then
    perform private.notify_plan(v_plan.organizer_id, v_uid, 'plan_joined', p_plan_id,
      private.display_name(v_uid) || ' se sumó a tu plan ' || v_plan.title);
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Salirme. status: ok | not_going | organizer (quien organiza cancela, no se sale)
-- ---------------------------------------------------------------------------
create function public.leave_plan(p_plan_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_organizer uuid;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  select organizer_id into v_organizer from public.plans where id = p_plan_id for update;
  if v_organizer = v_uid then return jsonb_build_object('status', 'organizer'); end if;
  update public.plan_attendees set status = 'left' where plan_id = p_plan_id and user_id = v_uid and status = 'going';
  if not found then return jsonb_build_object('status', 'not_going'); end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Sacar a alguien (organizador). status: ok | not_found | not_going
-- No se le avisa. También sirve después de la hora del plan, mientras el chat sigue abierto.
-- ---------------------------------------------------------------------------
create function public.remove_attendee(p_plan_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  perform 1 from public.plans where id = p_plan_id and organizer_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  update public.plan_attendees set status = 'removed'
   where plan_id = p_plan_id and user_id = p_user_id and user_id <> v_uid and status = 'going';
  if not found then return jsonb_build_object('status', 'not_going'); end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

-- ---------------------------------------------------------------------------
-- Chat: lista con no leídos, marcar como leído y aviso
-- ---------------------------------------------------------------------------
-- «Mensajes»: los chats abiertos de mis planes. Sin lo que escribió alguien con quien hay bloqueo.
create function public.my_plan_chats()
returns table (
  plan_id uuid, title text, category text, starts_at timestamptz, last_text text, last_sender_id uuid,
  last_sender_name text, last_at timestamptz, unread integer
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.title, p.category, p.starts_at, m.text, m.sender_id, pr.name, m.created_at,
    (select count(*)::int from public.plan_messages u
      where u.plan_id = p.id and u.created_at > a.last_read_at and u.sender_id <> a.user_id
        and not private.is_blocked_pair(a.user_id, u.sender_id))
    from public.plan_attendees a
    join public.plans p on p.id = a.plan_id
    left join lateral (
      select x.text, x.sender_id, x.created_at from public.plan_messages x
       where x.plan_id = p.id and not private.is_blocked_pair(a.user_id, x.sender_id)
       order by x.created_at desc, x.id desc limit 1
    ) m on true
    left join public.profiles pr on pr.id = m.sender_id
   where a.user_id = (select auth.uid()) and a.status = 'going' and p.status = 'active' and p.starts_at + interval '24 hours' > now()
   order by coalesce(m.created_at, a.joined_at) desc, p.id;
$$;

create function public.mark_plan_chat_read(p_plan_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- Primero el plan: borrar la cuenta de quien organiza también lo toma antes que sus filas.
  perform 1 from public.plans where id = p_plan_id for key share;
  update public.plan_attendees set last_read_at = clock_timestamp(), chat_notified = false
   where plan_id = p_plan_id and user_id = (select auth.uid()) and status = 'going';
  update public.notifications set read = true
   where user_id = (select auth.uid()) and type = 'plan_message' and content_id = p_plan_id::text and not read;
end;
$$;

-- RLS no espera a remove_attendee ni a leave_plan. Aquí sí: se toma el plan y se vuelve a revisar.
create function private.check_plan_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.plans where id = new.plan_id for share;
  if not exists (select 1 from public.plan_attendees
                  where plan_id = new.plan_id and user_id = new.sender_id and status = 'going') then
    raise exception 'Ya no estás en este plan.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger check_going before insert on public.plan_messages
  for each row execute function private.check_plan_message();

-- Un solo aviso por persona hasta que abra el chat, salvo que ese aviso se haya borrado. El orden fijo evita que dos mensajes a la vez se traben.
create function private.notify_plan_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
  v_to uuid;
begin
  select title into v_title from public.plans where id = new.plan_id;
  for v_to in
    select a.user_id from public.plan_attendees a
     where a.plan_id = new.plan_id and a.status = 'going' and a.user_id <> new.sender_id
       and (not a.chat_notified or not exists (
             select 1 from public.notifications n
              where n.user_id = a.user_id and n.type = 'plan_message' and n.content_id = new.plan_id::text))
       and not exists (select 1 from public.blocks b
                        where (b.blocker_id = a.user_id and b.blocked_id = new.sender_id)
                           or (b.blocker_id = new.sender_id and b.blocked_id = a.user_id))
     order by a.user_id for update of a
  loop
    update public.plan_attendees set chat_notified = true where plan_id = new.plan_id and user_id = v_to;
    perform private.notify_plan(v_to, new.sender_id, 'plan_message', new.plan_id, 'Hay mensajes nuevos en ' || v_title);
  end loop;
  return null;
end;
$$;
create trigger plan_messages_notify after insert on public.plan_messages
  for each row execute function private.notify_plan_message();

-- ---------------------------------------------------------------------------
-- Recordatorio una hora antes
-- ---------------------------------------------------------------------------
-- pg_cron corre cada minuto. Si se atrasa, todavía manda hasta 55 minutos antes; después ya no.
create function private.send_plan_reminders()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_plan record;
begin
  for v_plan in
    select id, title from public.plans
     where status = 'active' and reminded_at is null
       and starts_at > now() + interval '55 minutes' and starts_at <= now() + interval '60 minutes'
       and time_set_at <= starts_at - interval '60 minutes'
     order by id for update skip locked
  loop
    update public.plans set reminded_at = now() where id = v_plan.id;
    perform private.notify_plan(a.user_id, null, 'plan_reminder', v_plan.id, 'Falta una hora para tu plan ' || v_plan.title)
       from public.plan_attendees a where a.plan_id = v_plan.id and a.status = 'going';
  end loop;
end;
$$;
select cron.schedule('plan-reminders', '* * * * *', 'select private.send_plan_reminders()');

-- ---------------------------------------------------------------------------
-- Plan borrado: por un admin o porque quien organiza borró su cuenta
-- ---------------------------------------------------------------------------
create function private.on_plan_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'active' and old.starts_at > now() then
    perform private.notify_plan_cancelled(old.id, old.organizer_id, old.title);
  end if;
  return old;
end;
$$;
create trigger plans_notify_delete before delete on public.plans
  for each row execute function private.on_plan_delete();

-- ---------------------------------------------------------------------------
-- Bloqueo entre quien organiza y quien va: sale del plan, también de los pasados, y pierde el chat
-- ---------------------------------------------------------------------------
-- El nombre hace que corra antes que blocks_cancel_raite_seats: al bloquear y al borrar una cuenta se toman primero los
-- planes y luego los raites.
create function private.leave_plans_on_block()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_plan_user(new.blocker_id);
  perform 1 from public.plans where organizer_id in (new.blocker_id, new.blocked_id) order by id for update;
  update public.plan_attendees a set status = 'left'
    from public.plans p
   where p.id = a.plan_id and a.status = 'going'
     and ((p.organizer_id = new.blocker_id and a.user_id = new.blocked_id)
       or (p.organizer_id = new.blocked_id and a.user_id = new.blocker_id));
  return new;
end;
$$;
create trigger blocks_cancel_plan_attendance before insert on public.blocks
  for each row execute function private.leave_plans_on_block();

-- Borrar una cuenta toma primero sus planes, como las demás operaciones (ver lock_raites_on_user_delete).
create function private.lock_plans_on_user_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_plan_user(old.id);
  perform 1 from public.plans p
    where p.organizer_id = old.id
       or exists (select 1 from public.plan_attendees a where a.plan_id = p.id and a.user_id = old.id)
    order by p.id for update;
  return old;
end;
$$;
create trigger on_auth_user_delete_lock_plans before delete on auth.users
  for each row execute function private.lock_plans_on_user_delete();

-- ---------------------------------------------------------------------------
-- Reportes: tipos plan y plan_message
-- ---------------------------------------------------------------------------
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in (
  'post', 'comment', 'forum_question', 'forum_answer', 'message', 'user', 'map_location', 'raite', 'housing_listing',
  'plan', 'plan_message'
));

-- Igual que en 20261223000030, más plan y plan_message.
create or replace function public.notify_admins_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  objetivo text;
begin
  objetivo := case new.target_type
    when 'post' then 'una publicación'
    when 'comment' then 'un comentario'
    when 'forum_question' then 'una pregunta del foro'
    when 'forum_answer' then 'una respuesta del foro'
    when 'message' then 'un mensaje'
    when 'user' then 'un usuario'
    when 'map_location' then 'un lugar del mapa'
    when 'raite' then 'un raite'
    when 'housing_listing' then 'un anuncio de vivienda'
    when 'plan' then 'un plan'
    when 'plan_message' then 'un mensaje de un plan'
    else 'contenido'
  end;

  insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
  select distinct ur.user_id, new.reporter_id, 'report_created', new.id::text,
         'Nuevo reporte de ' || objetivo || ' pendiente de revisión'
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.role = 'admin'
    and ur.user_id <> new.reporter_id;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Push: título fijo para cada aviso de planes
-- ---------------------------------------------------------------------------
-- Igual que en 20261223000033, más los tipos plan_*. Sus textos ya traen el nombre cuando hace falta.
create or replace function public.enqueue_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := left(regexp_replace(coalesce(new.content_text, ''), '[[:space:][:cntrl:]]+', ' ', 'g'), 200);
  v_name text := private.display_name(new.from_user_id);
begin
  insert into public.push_queue (user_id, title, body, data)
  values (
    new.user_id,
    case new.type
      when 'chat_message' then 'Nuevo mensaje'
      when 'post_like' then 'Me gusta en tu publicación'
      when 'post_comment' then 'Comentario en tu publicación'
      when 'forum_question_comment' then 'Respuesta a tu pregunta'
      when 'forum_answer_like' then 'Me gusta en tu respuesta'
      when 'forum_answer_comment' then 'Comentario en tu respuesta'
      when 'friend_request' then 'Solicitud de amistad'
      when 'friend_accepted' then 'Solicitud de amistad aceptada'
      when 'raite_request' then 'Solicitud de raite'
      when 'raite_accepted' then 'Solicitud de raite aceptada'
      when 'raite_seat_requested' then 'Solicitud de lugar en tu raite'
      when 'raite_seat_accepted' then 'Lugar aceptado'
      when 'raite_seat_rejected' then 'Lugar no disponible'
      when 'plan_created' then 'Plan nuevo'
      when 'plan_joined' then 'Alguien se sumó a tu plan'
      when 'plan_updated' then 'Cambió tu plan'
      when 'plan_cancelled' then 'Plan cancelado'
      when 'plan_reminder' then 'Tu plan empieza en una hora'
      when 'plan_message' then 'Mensajes en tu plan'
      else 'Nueva notificación'
    end,
    case
      -- Avisos del sistema y reportes: sin persona. Los de lugares y planes ya traen el nombre en su texto.
      when new.from_user_id = new.user_id or new.type = 'report_created'
        or new.type like 'raite\_seat\_%' or new.type like 'plan\_%' then v_text
      when new.type = 'raite_request' then v_name || ' necesita un raite'
      when new.type in ('post_like', 'forum_answer_like', 'friend_request', 'friend_accepted', 'raite_accepted') then v_name
      else v_name || ': ' || v_text
    end,
    jsonb_build_object(
      'notification_id', new.id,
      'type', new.type,
      'from_user_id', new.from_user_id,
      'content_id', new.content_id,
      'related_content_id', new.related_content_id
    )
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos de ejecución
-- ---------------------------------------------------------------------------
revoke all on function private.count_plan_attendee(), private.notify_plan(uuid, uuid, text, uuid, text),
  private.lock_plan_user(uuid), private.clean_plan_line(text), private.clean_plan_details(text),
  private.check_plan_message(), private.my_campus(), private.is_friend(uuid), private.is_going_to_plan(uuid),
  private.is_plan_audience(uuid, uuid, text), private.is_plan_reported(uuid), private.is_plan_message_reported(uuid),
  private.is_plan_chat_open(uuid),
  private.plan_input_error(text, text, text, timestamptz, text, text, int, text),
  private.notify_plan_cancelled(uuid, uuid, text), private.notify_plan_message(), private.send_plan_reminders(),
  private.on_plan_delete(), private.leave_plans_on_block(), private.lock_plans_on_user_delete()
  from public, anon, authenticated;
grant execute on function private.my_campus(), private.is_friend(uuid), private.is_going_to_plan(uuid),
  private.is_plan_audience(uuid, uuid, text), private.is_plan_reported(uuid), private.is_plan_message_reported(uuid),
  private.is_plan_chat_open(uuid)
  to authenticated;

revoke all on function
  public.publish_plan(text, text, text, timestamptz, text, int, text, text),
  public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text),
  public.cancel_plan(uuid), public.join_plan(uuid, boolean), public.leave_plan(uuid), public.remove_attendee(uuid, uuid),
  public.my_plan_chats(), public.mark_plan_chat_read(uuid)
  from public, anon;
grant execute on function
  public.publish_plan(text, text, text, timestamptz, text, int, text, text),
  public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text),
  public.cancel_plan(uuid), public.join_plan(uuid, boolean), public.leave_plan(uuid), public.remove_attendee(uuid, uuid),
  public.my_plan_chats(), public.mark_plan_chat_read(uuid)
  to authenticated;
