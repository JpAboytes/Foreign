-- Solicitudes de raite a una cuenta que se borra (20261227000047_raites_sin_cuentas_borradas.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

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

-- Varias cuentas en el mismo `delete`: Eva, Fer y Gil se pidieron raite entre sí y a Beto. Los perfiles se borran antes de que
-- corran los triggers, así que quien pidió puede ya no existir; con las tres solicitudes el orden no importa.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'raite-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Eva'), ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'Fer'),
               ('99999999-9999-9999-9999-999999999999', 'Gil')) as u(id, name);
insert into public.raite_requests (requester_id, to_lat, to_lng, recipients) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 32.6, -115.4,
   '{ffffffff-ffff-ffff-ffff-ffffffffffff,99999999-9999-9999-9999-999999999999,bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb}'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 32.6, -115.4,
   '{eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee,99999999-9999-9999-9999-999999999999,bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb}'),
  ('99999999-9999-9999-9999-999999999999', 32.6, -115.4,
   '{eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee,ffffffff-ffff-ffff-ffff-ffffffffffff,bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb}');
update public.raite_requests
   set recipients = '{dddddddd-dddd-dddd-dddd-dddddddddddd,ffffffff-ffff-ffff-ffff-ffffffffffff,99999999-9999-9999-9999-999999999999}'
 where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

select lives_ok($$delete from auth.users where id in ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'ffffffff-ffff-ffff-ffff-ffffffffffff',
  '99999999-9999-9999-9999-999999999999')$$, 'se pueden borrar juntas varias cuentas que se pidieron raite');
select is((select recipients from public.raite_requests where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  '{dddddddd-dddd-dddd-dddd-dddddddddddd}'::uuid[], 'la de Beto pierde a las dos que se fueron');
select is_empty($$select 1 from public.raite_requests where requester_id in ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  'ffffffff-ffff-ffff-ffff-ffffffffffff', '99999999-9999-9999-9999-999999999999')$$, 'las de las cuentas borradas también se borran');

select * from finish();
rollback;
