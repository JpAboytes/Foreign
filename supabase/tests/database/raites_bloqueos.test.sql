-- Las solicitudes de raite respetan los bloqueos (20261224000037_raites_respetan_bloqueos.sql).
--   A = aaaaaaaa-... (pide el raite), B = bbbbbbbb-... (amigo de A, con bloqueo), C = cccccccc-... (amigo de A, sin bloqueo
--   mientras acepta), D = dddddddd-... (ajeno: sin amistad con A).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'raite-bloq-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Caro'), ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Dani')) as u(id, name);
insert into public.friendships (requester_id, addressee_id, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'accepted');

create function public.__como(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
-- Ubicación de la solicitud de A tal como la lee quien pregunta (respeta RLS).
create function public.__ve() returns text language sql as $$
  select from_lat || ',' || from_lng from public.raite_requests where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
$$;

-- ---------------------------------------------------------------------------
-- 1) El solicitante bloqueó al destinatario
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select lives_ok($$insert into public.raite_requests (requester_id, from_lat, from_lng, to_lat, to_lng, recipients)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 32.5, -116.9, 32.6, -117.0,
          array['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc']::uuid[])$$,
  'pedir raite con un amigo bloqueado entre los destinatarios no da error');
select is(public.__ve(), '32.5,-116.9', 'A sigue viendo su solicitud');

select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(public.__ve(), null, 'B, bloqueado por A, no ve la solicitud ni la ubicación');
select throws_ok($$select public.accept_raite('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'P0002', 'La solicitud ya no está disponible',
  'B no puede aceptarla y el error no menciona el bloqueo');
reset role;
select is((select status || ':' || coalesce(accepted_by::text, '-') from public.raite_requests where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'pending:-', 'la solicitud sigue pendiente');

set local role authenticated;
select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__ve(), '32.5,-116.9', 'C, sin bloqueo, sí la ve');

select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
delete from public.blocks where blocker_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(public.__ve(), '32.5,-116.9', 'al desbloquear, B vuelve a verla');

-- ---------------------------------------------------------------------------
-- 2) El destinatario bloqueó al solicitante
-- ---------------------------------------------------------------------------
insert into public.blocks (blocker_id, blocked_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.__ve(), null, 'B, que bloqueó a A, no ve la solicitud');
select throws_ok($$select public.accept_raite('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'P0002', 'La solicitud ya no está disponible',
  'ni puede aceptarla');
reset role;
select is((select status || ':' || coalesce(accepted_by::text, '-') from public.raite_requests where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'pending:-', 'sigue pendiente');
set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.__ve(), '32.5,-116.9', 'A, bloqueada por B, sigue viendo la suya');

select public.__como('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(public.__ve(), null, 'un usuario ajeno no la ve');
select throws_ok($$select public.accept_raite('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'P0002', 'La solicitud ya no está disponible',
  'ni puede aceptarla');

-- ---------------------------------------------------------------------------
-- 3) Otro amigo acepta; un bloqueo posterior le quita el acceso
-- ---------------------------------------------------------------------------
select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
select lives_ok($$select public.accept_raite('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'C, sin bloqueo, la acepta');
reset role;
select is((select status || ':' || accepted_by::text from public.raite_requests where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'accepted:cccccccc-cccc-cccc-cccc-cccccccccccc', 'queda aceptada por C');
set local role authenticated;
select is(public.__ve(), '32.5,-116.9', 'quien aceptó la ve');

select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__ve(), '32.5,-116.9', 'A sigue viendo la suya después de bloquear a quien aceptó');
select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__ve(), null, 'quien aceptó deja de verla si A lo bloquea');
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
delete from public.blocks where blocker_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__ve(), '32.5,-116.9', 'al desbloquear vuelve a verla');
insert into public.blocks (blocker_id, blocked_id) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.__ve(), null, 'y deja de verla si es quien aceptó el que bloquea');
delete from public.blocks where blocker_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select is(public.__ve(), '32.5,-116.9', 'al quitar su bloqueo la ve otra vez');

-- ---------------------------------------------------------------------------
-- 4) Permisos de accept_raite
-- ---------------------------------------------------------------------------
reset role;
select ok(has_function_privilege('authenticated', 'public.accept_raite(uuid)', 'execute'), 'authenticated puede ejecutar accept_raite');
select ok(not has_function_privilege('anon', 'public.accept_raite(uuid)', 'execute'), 'anon no');
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select is_empty($$select 1 from public.raite_requests$$, 'sin sesión no se ve ninguna solicitud');

select * from finish();
rollback;
