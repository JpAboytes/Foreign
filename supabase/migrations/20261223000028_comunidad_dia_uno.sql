-- Comunidad desde el día uno: campus, visibilidad de lugares y sugerencias de personas.
-- Spec: docs/specs/2026-12-23-comunidad.md

-- ---------------------------------------------------------------------------
-- campuses: catálogo que la app lee (también antes de iniciar sesión, para el registro)
-- ---------------------------------------------------------------------------
create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  university text not null check (char_length(university) between 1 and 200),
  -- Siglas: se copian a profiles.university, que es por lo que filtran el feed y los mentores.
  short_name text not null check (char_length(short_name) between 1 and 100),
  campus text not null check (char_length(campus) between 1 and 100),
  city text not null check (char_length(city) between 1 and 100),
  state text not null check (char_length(state) between 1 and 100),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (short_name, campus)
);
alter table public.campuses enable row level security;

create policy "campuses_select_anon" on public.campuses for select to anon using (is_active);
create policy "campuses_select" on public.campuses for select to authenticated
  using (is_active or (select private.is_admin()));
create policy "campuses_insert_admin" on public.campuses for insert to authenticated
  with check ((select private.is_admin()));
create policy "campuses_update_admin" on public.campuses for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "campuses_delete_admin" on public.campuses for delete to authenticated
  using ((select private.is_admin()));
revoke all on public.campuses from anon, authenticated;
grant select on public.campuses to anon;
grant select, insert, update, delete on public.campuses to authenticated;

-- Coordenadas aproximadas (~1-2 km): solo centran el mapa y el radio de 30 km.
insert into public.campuses (university, short_name, campus, city, state, latitude, longitude) values
  ('CETYS Universidad', 'CETYS', 'Mexicali', 'Mexicali', 'Baja California', 32.65, -115.41),
  ('CETYS Universidad', 'CETYS', 'Tijuana', 'Tijuana', 'Baja California', 32.50, -116.93),
  ('CETYS Universidad', 'CETYS', 'Ensenada', 'Ensenada', 'Baja California', 31.86, -116.60),
  ('Universidad Autónoma de Baja California', 'UABC', 'Mexicali', 'Mexicali', 'Baja California', 32.63, -115.44),
  ('Universidad Autónoma de Baja California', 'UABC', 'Tijuana', 'Tijuana', 'Baja California', 32.53, -116.97),
  ('Universidad Autónoma de Baja California', 'UABC', 'Ensenada', 'Ensenada', 'Baja California', 31.86, -116.67),
  ('Universidad Nacional Autónoma de México', 'UNAM', 'Ciudad Universitaria', 'Ciudad de México', 'Ciudad de México', 19.33, -99.18),
  ('Instituto Politécnico Nacional', 'IPN', 'Zacatenco', 'Ciudad de México', 'Ciudad de México', 19.50, -99.13),
  ('Tecnológico de Monterrey', 'ITESM', 'Monterrey', 'Monterrey', 'Nuevo León', 25.65, -100.29);

-- ---------------------------------------------------------------------------
-- profiles: campus, estado de origen y aparecer en sugerencias
-- ---------------------------------------------------------------------------
create function private.is_origin_state(p_state text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_state = any (array[
    'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua',
    'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero',
    'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla',
    'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas',
    'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', 'Extranjero'
  ]);
$$;
revoke all on function private.is_origin_state(text) from public, anon;
-- El check de profiles se evalúa con el rol que escribe.
grant execute on function private.is_origin_state(text) to authenticated, service_role;

alter table public.profiles
  add column campus_id uuid references public.campuses (id) on delete set null,
  add column origin_state text check (private.is_origin_state(origin_state)),
  add column discoverable boolean not null default true;
create index profiles_campus_id_idx on public.profiles (campus_id);

-- Con campus elegido, university siempre son sus siglas; sin campus, es el texto que escriba la persona.
create function private.sync_profile_university()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.campus_id is not null then
    select c.short_name into new.university from public.campuses c where c.id = new.campus_id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_profile_university() from public, anon, authenticated;
create trigger profiles_sync_university
  before insert or update of campus_id, university on public.profiles
  for each row execute function private.sync_profile_university();

-- Corregir las siglas de un campus corrige también los perfiles que lo eligieron.
create function private.sync_campus_short_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set university = new.short_name where campus_id = new.id;
  return null;
end;
$$;
revoke all on function private.sync_campus_short_name() from public, anon, authenticated;
create trigger campuses_sync_short_name
  after update of short_name on public.campuses
  for each row when (old.short_name is distinct from new.short_name)
  execute function private.sync_campus_short_name();

-- Igual que en 20261206000024, más campus_id y origin_state.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_terms text := nullif(left(meta ->> 'terms_version', 20), '');
  v_name text := left(coalesce(meta ->> 'name', meta ->> 'full_name', ''), 100);
  v_university text := nullif(left(meta ->> 'university', 100), '');
  v_origin text := nullif(left(meta ->> 'origin', 100), '');
  v_campus uuid;
  v_state text := meta ->> 'origin_state';
begin
  -- Un campus o estado que no exista se descarta: el alta nunca falla por esto.
  select c.id into v_campus from public.campuses c
   where c.id::text = lower(meta ->> 'campus_id') and c.is_active;
  if not private.is_origin_state(v_state) then
    v_state := null;
  end if;

  if private.contains_objectionable_content(v_name) then
    v_name := '';
  end if;
  if private.contains_objectionable_content(v_university) then
    v_university := null;
  end if;
  if private.contains_objectionable_content(v_origin) then
    v_origin := null;
  end if;

  insert into public.profiles (id, name, photo_url, university, origin, interests, terms_accepted_at, terms_version, campus_id, origin_state)
  values (
    new.id,
    v_name,
    meta ->> 'avatar_url',
    v_university,
    v_origin,
    case
      when jsonb_typeof(meta -> 'interests') = 'array'
        then array(
          select i
          from (
            select left(value, 50) as i, ord
            from jsonb_array_elements_text(meta -> 'interests') with ordinality as e(value, ord)
            order by ord
            limit 20
          ) x
          where not private.contains_objectionable_content(i)
          order by ord
        )
      else '{}'::text[]
    end,
    case when v_terms is not null then now() end,
    v_terms,
    v_campus,
    v_state
  );
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- map_locations: comunidad o solo amigos
-- ---------------------------------------------------------------------------
-- Los lugares que ya existan se guardaron cuando el mapa solo los mostraba a amigos: se quedan así.
alter table public.map_locations
  add column visibility text not null default 'friends' check (visibility in ('community', 'friends'));
alter table public.map_locations alter column visibility set default 'community';
create index map_locations_lat_lng_idx on public.map_locations (latitude, longitude);

-- La amistad ahora da acceso a lugares privados. Sin esto, quien recibe una solicitud podía cambiar
-- requester_id al aceptarla y hacerse «amigo» de cualquiera. La app solo actualiza status.
revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

drop policy "map_locations_select" on public.map_locations;
create policy "map_locations_select" on public.map_locations for select to authenticated
  using (
    created_by = (select auth.uid())
    or (select private.is_admin())
    or (
      not private.is_blocked_pair((select auth.uid()), created_by)
      and (
        visibility = 'community'
        or exists (
          select 1 from public.friendships f
          where f.status = 'accepted'
            and ((f.requester_id = (select auth.uid()) and f.addressee_id = created_by)
              or (f.addressee_id = (select auth.uid()) and f.requester_id = created_by))
        )
      )
    )
  );

-- Las calificaciones siguen al lugar: la subconsulta pasa por la política de map_locations.
drop policy "map_location_ratings_select" on public.map_location_ratings;
create policy "map_location_ratings_select" on public.map_location_ratings for select to authenticated
  using (exists (select 1 from public.map_locations l where l.id = location_id));
drop policy "map_location_ratings_insert_own" on public.map_location_ratings;
create policy "map_location_ratings_insert_own" on public.map_location_ratings for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.map_locations l where l.id = location_id)
  );

-- ---------------------------------------------------------------------------
-- suggest_people: «Foráneos como tú»
-- ---------------------------------------------------------------------------
-- Puntos: mismo campus 3, mismo estado de origen 2, cada interés en común 1 (máximo 3). Mínimo 1.
-- «Extranjero» no suma: dos personas pueden venir de países distintos.
-- Security invoker: respeta RLS; los bloqueos en ambas direcciones salen de private.is_blocked_pair.
create function public.suggest_people(p_limit integer default 20)
returns table (
  id uuid,
  name text,
  photo_url text,
  university text,
  origin_state text,
  same_campus boolean,
  same_state boolean,
  shared_interests text[],
  score integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select p.id, p.campus_id, p.origin_state, p.interests
    from public.profiles p
    where p.id = (select auth.uid())
  ),
  candidates as (
    select
      p.id, p.name, p.photo_url, p.university, p.origin_state, p.created_at,
      coalesce(p.campus_id = me.campus_id, false) as same_campus,
      coalesce(p.origin_state = me.origin_state and p.origin_state <> 'Extranjero', false) as same_state,
      array(
        select i from unnest(p.interests) as i
        intersect
        select i from unnest(me.interests) as i
        order by 1
      ) as shared_interests
    from public.profiles p
    cross join me
    where p.id <> me.id
      and p.discoverable
      and p.name <> ''
      and not exists (
        select 1 from public.friendships f
        where (f.requester_id = me.id and f.addressee_id = p.id)
           or (f.addressee_id = me.id and f.requester_id = p.id)
      )
  ),
  scored as (
    select c.*,
      (case when c.same_campus then 3 else 0 end)
      + (case when c.same_state then 2 else 0 end)
      + least(cardinality(c.shared_interests), 3) as score
    from candidates c
  )
  select s.id, s.name, s.photo_url, s.university, s.origin_state,
         s.same_campus, s.same_state, s.shared_interests, s.score
  from scored s
  where s.score > 0
    and not private.is_blocked_pair((select auth.uid()), s.id)
  order by s.score desc, s.created_at desc, s.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.suggest_people(integer) from public, anon;
grant execute on function public.suggest_people(integer) to authenticated;
