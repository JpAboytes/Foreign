-- Las fechas las pone el servidor (20261224000040_fechas_del_servidor.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fecha-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto')) as u(id, name);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

insert into public.posts (id, user_id, caption, created_at) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola', '2099-01-01');
insert into public.comments (post_id, user_id, text, created_at) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola', '2099-01-01');
insert into public.map_locations (created_by, title, latitude, longitude, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tacos', 32.6, -115.4, '2099-01-01');
insert into public.reports (reporter_id, target_type, target_id, reason, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'user', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Otro', '2000-01-01');
insert into public.chat_sessions (id, mentor_id, student_id, last_message, last_message_at) values
  ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola', '2099-01-01');
insert into public.messages (session_id, sender_id, text, created_at) values
  ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola', '2000-01-01');

-- now() es la misma en toda la transacción, así que la fecha del servidor se compara exacta.
select is((select created_at from public.posts where id = '10000000-0000-0000-0000-000000000001'), now(), 'una publicación no se puede fechar en el futuro');
select is((select created_at from public.comments where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), now(), 'un comentario tampoco');
select is((select created_at from public.map_locations where created_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), now(), 'un lugar tampoco');
select is((select created_at from public.reports where reporter_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), now(), 'un reporte no se puede fechar en el pasado');
select is((select created_at from public.messages where sender_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), now(), 'un mensaje tampoco');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), now(), 'una conversación nueva usa la hora del servidor');

reset role;
update public.posts set created_at = '2026-01-01' where id = '10000000-0000-0000-0000-000000000001';
update public.chat_sessions set last_message_at = '2026-01-01' where id = '20000000-0000-0000-0000-000000000001';
select is((select created_at from public.posts where id = '10000000-0000-0000-0000-000000000001'), '2026-01-01'::timestamptz, 'el servidor sí puede fijar una fecha');

set local role authenticated;
update public.posts set caption = 'editado', created_at = '2099-01-01' where id = '10000000-0000-0000-0000-000000000001';
select is((select created_at from public.posts where id = '10000000-0000-0000-0000-000000000001'), '2026-01-01'::timestamptz, 'el autor no cambia la fecha de su publicación');
select is((select caption from public.posts where id = '10000000-0000-0000-0000-000000000001'), 'editado', 'el resto de la edición se guarda');
select lives_ok($$update public.chat_sessions set last_message = 'otro', last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001'$$, 'un teléfono con la hora mal puesta manda su mensaje sin error');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), '2026-01-01'::timestamptz, 'y la fecha de la conversación no la cambia el cliente');

select * from finish();
rollback;
