-- Solicitudes de raite a una cuenta que se borra (20261227000047_raites_sin_cuentas_borradas.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'raite-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Caro'), ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Dani')) as u(id, name);

-- Beto les pide a Ana y a Dani; Caro solo a Ana; Dani solo a Beto; Ana a Dani.
insert into public.raite_requests (requester_id, to_lat, to_lng, recipients) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 32.6, -115.4, '{aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa,dddddddd-dddd-dddd-dddd-dddddddddddd}'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 32.6, -115.4, '{aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa}'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 32.6, -115.4, '{bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb}'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 32.6, -115.4, '{dddddddd-dddd-dddd-dddd-dddddddddddd}');

select lives_ok($$delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$, 'Ana borra su cuenta');
select is((select recipients from public.raite_requests where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  '{dddddddd-dddd-dddd-dddd-dddddddddddd}'::uuid[], 'la solicitud de Beto sigue, ya sin Ana');
select is_empty($$select 1 from public.raite_requests where requester_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'$$,
  'la de Caro se borra: solo se la había pedido a Ana');
select is((select recipients from public.raite_requests where requester_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  '{bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb}'::uuid[], 'la de Dani, que no incluía a Ana, no cambia');
select is_empty($$select 1 from public.raite_requests where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$, 'la propia de Ana se borra');
select ok(not has_function_privilege('authenticated', 'private.forget_raite_recipient()', 'execute'), 'ningún cliente puede llamar a la función');

select * from finish();
rollback;
