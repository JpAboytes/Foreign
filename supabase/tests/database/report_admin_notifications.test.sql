-- Aviso a administradores al crear un reporte (20261208000026_notify_admins_on_report.sql).
--   A = aaaaaaaa-... (normal, reportero), B = bbbbbbbb-... (normal), C = cccccccc-... (admin),
--   E = eeeeeeee-... (admin que también reporta).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rep-a@test.invalid', '{"name":"Ana","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rep-b@test.invalid', '{"name":"Beto","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rep-c@test.invalid', '{"name":"Carla Admin","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rep-e@test.invalid', '{"name":"Eva Admin","terms_version":"2026-10"}'::jsonb, now(), now());
insert into public.user_roles (user_id, role) values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'admin');

-- Las notificaciones de otros triggers (si las hubiera) no interesan: se filtra por type.

-- 1) A (normal) reporta una publicación con un motivo y un target_id identificables.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.reports (id, reporter_id, target_type, target_id, reason)
  values ('90000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'post',
          'objetivo-secreto-123', 'motivo-secreto-xyz')$$,
  'un usuario normal puede reportar (el trigger no rompe el insert)');
reset role;

select is((select count(*) from public.notifications
           where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' and type = 'report_created'
             and content_id = '90000000-0000-0000-0000-000000000001')::int, 1,
  'el admin C recibe exactamente 1 notificación report_created');
select is((select count(*) from public.notifications
           where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' and type = 'report_created')::int, 1,
  'el admin E también recibe 1 notificación');
select is((select count(*) from public.notifications
           where user_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
             and type = 'report_created')::int, 0,
  'los usuarios no admin (reportero incluido) no reciben notificación');
select is((select content_text from public.notifications
           where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' and type = 'report_created'),
  'Nuevo reporte de una publicación pendiente de revisión',
  'el texto indica solo el tipo de objetivo');
select is((select count(*) from public.notifications
           where type = 'report_created'
             and (content_text like '%secreto%' or coalesce(related_content_id, '') like '%secreto%'))::int, 0,
  'el texto no incluye el motivo ni el target_id reportados');
select is((select count(*) from public.push_queue
           where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' and data ->> 'type' = 'report_created')::int, 1,
  'el trigger de push encola un push para el admin');

-- 2) E (admin) reporta: se avisa a C pero no a E.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'role', 'authenticated')::text, true);
insert into public.reports (id, reporter_id, target_type, target_id, reason)
  values ('90000000-0000-0000-0000-000000000002', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'message', 'm1', 'spam');
reset role;
select is((select count(*) from public.notifications
           where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' and content_id = '90000000-0000-0000-0000-000000000002')::int, 0,
  'un admin que reporta no se avisa a sí mismo');
select is((select count(*) from public.notifications
           where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' and content_id = '90000000-0000-0000-0000-000000000002')::int, 1,
  'el otro admin sí recibe el aviso del reporte del admin');

select * from finish();
rollback;
