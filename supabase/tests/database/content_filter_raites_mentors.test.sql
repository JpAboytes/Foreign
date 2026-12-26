-- Pruebas del filtro de contenido en raites y mentors (20261207000025_content_filter_raites_mentors.sql).
-- Cómo correrlas: ver supabase/tests/README.md
--   E = eeeeeeee-... (conductor y mentor). El filtro aplica a todos los roles, así que se corre como postgres.

begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---------------------------------------------------------------------------
-- Preparación (como postgres): handle_new_user crea el perfil al insertar en auth.users
-- ---------------------------------------------------------------------------
insert into public.universities (short_name, name) values ('UPX', 'Universidad Prueba');
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'cf-e@test.invalid', '{"name":"Eva","terms_version":"2026-10"}'::jsonb, now(), now());

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
select has_trigger('public', 'raites', 'content_filter_check', 'raites tiene el trigger content_filter_check');
select has_trigger('public', 'mentors', 'content_filter_check', 'mentors tiene el trigger content_filter_check');

-- ---------------------------------------------------------------------------
-- raites
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.raites (driver_id, origin, destination, departs_at, university, departure_tz) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eres un pendejo', 'Centro', now() + interval '1 day', 'UPX', 'America/Tijuana')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'raites: un origin ofensivo se rechaza con el mensaje es-MX');
select throws_ok(
  $$insert into public.raites (driver_id, origin, destination, departs_at, university, departure_tz) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Centro', 'eres un pendejo', now() + interval '1 day', 'UPX', 'America/Tijuana')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'raites: un destination ofensivo se rechaza');
select throws_ok(
  $$insert into public.raites (driver_id, origin, destination, departs_at, university, departure_tz, notes) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Centro', 'Campus', now() + interval '1 day', 'UPX', 'America/Tijuana', 'eres un pendejo')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'raites: unas notes ofensivas se rechazan');
select lives_ok(
  $$insert into public.raites (id, driver_id, origin, destination, departs_at, university, departure_tz, notes) values ('70000000-0000-0000-0000-0000000000e1', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Culiacán', 'Campus', now() + interval '1 day', 'UPX', 'America/Tijuana', 'Llevo mi computadora')$$,
  'raites: un raite limpio se inserta');
select throws_ok(
  $$update public.raites set notes = 'eres un pendejo' where id = '70000000-0000-0000-0000-0000000000e1'$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'raites: editar notes a algo ofensivo se rechaza');
select lives_ok(
  $$update public.raites set seats = 3 where id = '70000000-0000-0000-0000-0000000000e1'$$,
  'raites: editar una columna no filtrada funciona');

-- ---------------------------------------------------------------------------
-- mentors
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.mentors (user_id, bio) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eres un pendejo')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'mentors: una bio ofensiva se rechaza');
select throws_ok(
  $$insert into public.mentors (user_id, bio, topics) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Hola', array['becas', 'eres un pendejo'])$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'mentors: un elemento ofensivo de topics se rechaza');
select lives_ok(
  $$insert into public.mentors (user_id, bio, topics) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Estudio en Culiacán y uso mi computadora', array['becas', 'Culiacán', 'computadora'])$$,
  'mentors: bio y topics limpios se insertan');
select throws_ok(
  $$update public.mentors set bio = 'eres un pendejo' where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'mentors: editar la bio a algo ofensivo se rechaza');
select throws_ok(
  $$update public.mentors set topics = array['becas', 'p3nd3j0'] where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'mentors: editar topics con un elemento ofensivo se rechaza');
select lives_ok(
  $$update public.mentors set is_available = false where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'$$,
  'mentors: editar una columna no filtrada (is_available) funciona');

select * from finish();
rollback;
