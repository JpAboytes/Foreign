-- Roomies y vivienda: anuncios, hábitos, compatibilidad, fotos y reportes.
-- Spec: docs/specs/2026-12-23-roomies.md
-- Requiere 20261223000028 (campuses).

-- ---------------------------------------------------------------------------
-- Declaración de 18+: una por persona, compartida con raites y eventos
-- ---------------------------------------------------------------------------
-- Es una declaración, no una verificación. No se edita ni se retira; se borra con la cuenta.
create table public.adult_confirmations (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  confirmed_at timestamptz not null default now()
);
alter table public.adult_confirmations enable row level security;
create policy "adult_confirmations_select_own" on public.adult_confirmations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "adult_confirmations_insert_own" on public.adult_confirmations for insert to authenticated
  with check (user_id = (select auth.uid()));
revoke all on public.adult_confirmations from anon, authenticated;
-- confirmed_at lo pone la base.
grant select, insert (user_id) on public.adult_confirmations to authenticated;

-- ---------------------------------------------------------------------------
-- housing_listings
-- ---------------------------------------------------------------------------
-- Las cuentas anónimas también usan el rol authenticated: aquí no entran.
create function private.is_registered()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;
revoke all on function private.is_registered() from public, anon;
grant execute on function private.is_registered() to authenticated;

create table public.housing_listings (
  id uuid primary key default gen_random_uuid(),
  -- La app no lo manda: sale de la sesión.
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- room = «Tengo cuarto», whole_place = «Depa completo», seeking = «Busco cuarto».
  kind text not null check (kind in ('room', 'whole_place', 'seeking')),
  campus_id uuid not null references public.campuses (id),
  -- Colonia o zona, nunca la dirección.
  zone text not null check (char_length(btrim(zone)) between 2 and 80),
  -- Pesos al mes; en «Busco cuarto» es el presupuesto máximo.
  price_mxn integer not null check (price_mxn between 1 and 200000),
  available_from date not null check (isfinite(available_from)),
  min_stay_months smallint check (min_stay_months between 1 and 24),
  services text[] not null default '{}' check (services <@ array['water', 'electricity', 'internet', 'gas'] and cardinality(services) <= 4),
  furnished boolean not null default false,
  -- «Prefiero compartir con…»: solo una etiqueta, no se filtra por ella.
  living_preference text check (living_preference in ('women', 'men')),
  description text not null default '' check (char_length(description) <= 1000),
  -- Rutas en el bucket housing-photos: <owner_id>/<archivo>.
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 6),
  status text not null default 'active' check (status in ('active', 'paused', 'taken')),
  expires_at timestamptz not null default now() + interval '30 days',
  -- Oculto por reportes o por un admin.
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index housing_listings_campus_created_idx on public.housing_listings (campus_id, created_at desc);
create index housing_listings_owner_id_idx on public.housing_listings (owner_id);
create index housing_listings_photo_paths_idx on public.housing_listings using gin (photo_paths);
alter table public.housing_listings enable row level security;

-- Lo que ve cualquier persona registrada. Única definición: la usan la política y roommate_match.
create function private.is_listing_public(p_owner uuid, p_status text, p_expires_at timestamptz, p_hidden_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status = 'active'
     and p_expires_at > now()
     and p_hidden_at is null
     and private.is_registered()
     and not private.is_blocked_pair(auth.uid(), p_owner);
$$;
revoke all on function private.is_listing_public(uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function private.is_listing_public(uuid, text, timestamptz, timestamptz) to authenticated;

create policy "housing_listings_select" on public.housing_listings for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_listing_public(owner_id, status, expires_at, hidden_at)
  );
create policy "housing_listings_insert_own" on public.housing_listings for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.is_registered()));
create policy "housing_listings_update_own" on public.housing_listings for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "housing_listings_delete_own_or_admin" on public.housing_listings for delete to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_admin()));

revoke all on public.housing_listings from anon, authenticated;
grant select, delete on public.housing_listings to authenticated;
-- Fuera de owner_id, expires_at, hidden_at y created_at: esos solo cambian por las funciones de abajo.
grant insert (kind, campus_id, zone, price_mxn, available_from, min_stay_months, services, furnished,
              living_preference, description, photo_paths, status),
      update (kind, campus_id, zone, price_mxn, available_from, min_stay_months, services, furnished,
              living_preference, description, photo_paths, status)
  on public.housing_listings to authenticated;

-- 18+, máximo 3 activas y fotos de la carpeta propia. La app reconoce cada error por su hint.
create function private.check_housing_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(new.photo_paths) as p where p is null or p not like new.owner_id::text || '/%') then
    raise exception 'Las fotos deben ser tuyas.' using errcode = 'P0001', hint = 'invalid_photo_path';
  end if;

  if tg_op = 'INSERT'
     and not exists (select 1 from public.adult_confirmations a where a.user_id = new.owner_id) then
    raise exception 'Confirma que tienes 18 años o más para publicar.'
      using errcode = 'P0001', hint = 'adult_confirmation_required';
  end if;

  if new.status = 'active' and new.expires_at > now()
     and (tg_op = 'INSERT' or old.status <> 'active' or old.expires_at <= now()) then
    -- Dos publicaciones a la vez no deben contar las mismas filas.
    perform pg_advisory_xact_lock(hashtextextended('housing_listings:' || new.owner_id::text, 0));
    if (select count(*) from public.housing_listings l
         where l.owner_id = new.owner_id and l.id <> new.id
           and l.status = 'active' and l.expires_at > now()) >= 3 then
      raise exception 'Ya tienes 3 publicaciones activas. Pausa o borra una para publicar otra.'
        using errcode = 'P0001', hint = 'listing_limit';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.check_housing_listing() from public, anon, authenticated;
create trigger housing_listings_check
  before insert or update of status, expires_at, photo_paths on public.housing_listings
  for each row execute function private.check_housing_listing();

create trigger content_filter_check
  before insert or update of zone, description on public.housing_listings
  for each row execute function private.reject_objectionable_content('zone', 'description');

-- Renovar: vuelve a estar activa por 30 días a partir de hoy. Una oculta sigue oculta.
create function public.renew_housing_listing(p_listing_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires timestamptz;
begin
  update public.housing_listings
     set status = 'active', expires_at = now() + interval '30 days'
   where id = p_listing_id and owner_id = (select auth.uid())
  returning expires_at into v_expires;
  if not found then
    raise exception 'No encontramos esa publicación.' using errcode = 'P0002';
  end if;
  return v_expires;
end;
$$;
revoke all on function public.renew_housing_listing(uuid) from public, anon;
grant execute on function public.renew_housing_listing(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- roomie_profiles: las respuestas de hábitos son privadas, también para el admin
-- ---------------------------------------------------------------------------
create table public.roomie_profiles (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  schedule smallint not null check (schedule between 0 and 2),       -- madrugo, intermedio, me desvelo
  cleanliness smallint not null check (cleanliness between 0 and 2), -- diario, cada semana, cuando se puede
  guests smallint not null check (guests between 0 and 2),           -- casi nunca, a veces, seguido
  noise smallint not null check (noise between 0 and 2),             -- silencio, normal, música y ambiente
  smoking smallint not null check (smoking between 0 and 2),         -- prefiero sin humo, me da igual, fumo
  pets smallint not null check (pets between 0 and 2)                -- prefiero sin mascotas, me da igual, tengo
);
alter table public.roomie_profiles enable row level security;
create policy "roomie_profiles_select_own" on public.roomie_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "roomie_profiles_insert_own" on public.roomie_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_registered()));
create policy "roomie_profiles_update_own" on public.roomie_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "roomie_profiles_delete_own" on public.roomie_profiles for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.roomie_profiles from anon, authenticated;
grant select, insert, update, delete on public.roomie_profiles to authenticated;

-- Compatibilidad entre quien pregunta y quien publica cada anuncio. Alta 9-12, Media 6-8, Baja 0-5; un choque
-- en fumar o mascotas nunca da Alta. Sin fila: anuncio propio, no visible, «Depa completo», o falta que uno conteste.
-- Security definer porque lee las respuestas del otro; no las devuelve.
create function public.roommate_match(p_listing_ids uuid[])
returns table (
  listing_id uuid,
  level text,
  matches text[],  -- 2 puntos
  similar_habits text[],  -- 1 punto
  clashes text[]  -- 0 puntos
)
language sql
stable
security definer
set search_path = ''
as $$
  with answers as (
    select l.id, h.ord, h.habit,
      case
        when h.habit in ('smoking', 'pets') then case when abs(h.mine - h.theirs) = 2 then 0 else 2 end
        else 2 - abs(h.mine - h.theirs)
      end as points
    from public.housing_listings l
    join public.roomie_profiles them on them.user_id = l.owner_id
    join public.roomie_profiles me on me.user_id = (select auth.uid())
    cross join lateral (values
      (1, 'schedule', me.schedule, them.schedule),
      (2, 'cleanliness', me.cleanliness, them.cleanliness),
      (3, 'guests', me.guests, them.guests),
      (4, 'noise', me.noise, them.noise),
      (5, 'smoking', me.smoking, them.smoking),
      (6, 'pets', me.pets, them.pets)
    ) as h(ord, habit, mine, theirs)
    where l.id = any (p_listing_ids)
      and l.kind in ('room', 'seeking')
      and l.owner_id <> (select auth.uid())
      and private.is_listing_public(l.owner_id, l.status, l.expires_at, l.hidden_at)
  )
  select a.id,
    case
      when sum(a.points) >= 9 and not bool_or(a.habit in ('smoking', 'pets') and a.points = 0) then 'high'
      when sum(a.points) >= 6 then 'medium'
      else 'low'
    end,
    coalesce(array_agg(a.habit order by a.ord) filter (where a.points = 2), '{}'),
    coalesce(array_agg(a.habit order by a.ord) filter (where a.points = 1), '{}'),
    coalesce(array_agg(a.habit order by a.ord) filter (where a.points = 0), '{}')
  from answers a
  group by a.id;
$$;
revoke all on function public.roommate_match(uuid[]) from public, anon;
grant execute on function public.roommate_match(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- housing-photos: bucket privado; la app pide enlaces temporales
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('housing-photos', 'housing-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- La subconsulta pasa por la política de housing_listings: quien no ve el anuncio no ve sus fotos.
create policy "housing_photos_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'housing-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.housing_listings l where l.photo_paths @> array[objects.name])
    )
  );
create policy "housing_photos_insert_own_folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'housing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_registered())
  );
create policy "housing_photos_delete_own_or_admin" on storage.objects for delete to authenticated
  using (
    bucket_id = 'housing-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

-- ---------------------------------------------------------------------------
-- Reportes: tipo housing_listing, ocultar al tercero y moderar
-- ---------------------------------------------------------------------------
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in (
  'post', 'comment', 'forum_question', 'forum_answer', 'message', 'user', 'map_location', 'raite', 'housing_listing'
));

-- Igual que en 20261208000026, más housing_listing.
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
revoke all on function public.notify_admins_on_report() from public, anon, authenticated;

-- Cuentan reportes abiertos de personas distintas; no cuentan el dueño ni las cuentas anónimas.
create function private.hide_reported_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_owner uuid;
begin
  -- El bloqueo de la fila evita que dos reportes simultáneos se cuenten sin verse.
  select l.id, l.owner_id into v_id, v_owner
    from public.housing_listings l
   where l.id::text = lower(new.target_id) and l.hidden_at is null
     for update;
  if not found then
    return null;
  end if;
  if (select count(distinct r.reporter_id)
        from public.reports r
        join auth.users u on u.id = r.reporter_id
       where r.target_type = 'housing_listing'
         and lower(r.target_id) = v_id::text
         and r.status = 'open'
         and r.reporter_id <> v_owner
         and not coalesce(u.is_anonymous, false)) >= 3 then
    update public.housing_listings set hidden_at = now() where id = v_id;
  end if;
  return null;
end;
$$;
revoke all on function private.hide_reported_listing() from public, anon, authenticated;
create trigger reports_hide_housing_listing
  after insert on public.reports
  for each row when (new.target_type = 'housing_listing')
  execute function private.hide_reported_listing();

-- Un admin oculta o restaura. Restaurar descarta los reportes abiertos: si no, el siguiente la ocultaría otra vez.
create function public.admin_set_listing_hidden(p_listing_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update public.housing_listings
     set hidden_at = case when p_hidden then coalesce(hidden_at, now()) end
   where id = p_listing_id;
  if not found then
    raise exception 'No encontramos esa publicación.' using errcode = 'P0002';
  end if;
  if not p_hidden then
    update public.reports
       set status = 'dismissed', reviewed_by = (select auth.uid()), reviewed_at = now()
     where target_type = 'housing_listing' and lower(target_id) = p_listing_id::text and status = 'open';
  end if;
end;
$$;
revoke all on function public.admin_set_listing_hidden(uuid, boolean) from public, anon;
grant execute on function public.admin_set_listing_hidden(uuid, boolean) to authenticated;
