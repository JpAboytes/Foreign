-- Pruebas de RLS con varios usuarios (A, B, D normales y C admin).
-- Verifican COMPORTAMIENTO (quién puede leer/escribir qué), no nombres de políticas, así que
-- pasan igual con o sin 20261114000020_merge_permissive_policies.sql.
-- Cómo correrlas: ver supabase/tests/README.md
--   A = aaaaaaaa-..., B = bbbbbbbb-..., C = cccccccc-... (admin), D = dddddddd-... (sin relación con A/B)
-- Los UPDATE/DELETE bloqueados por RLS no fallan: afectan 0 filas; por eso se relee el valor como postgres.

begin;
create extension if not exists pgtap with schema extensions;

select plan(123);

-- ---------------------------------------------------------------------------
-- Preparación (como postgres)
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-a@test.invalid', '{"name":"Ana","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-b@test.invalid', '{"name":"Beto","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-c@test.invalid', '{"name":"Carla Admin","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-d@test.invalid', '{"name":"Dani","terms_version":"2026-10"}'::jsonb, now(), now());

-- C es admin por user_roles (el único mecanismo de rol; is_admin() lee de ahí).
insert into public.user_roles (user_id, role) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin');

-- Contenido sembrado
insert into public.posts (id, user_id, caption) values
  ('10000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'post de B'),
  ('10000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'post de A para comentarios');
insert into public.map_locations (id, created_by, title, latitude, longitude) values
  ('50000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lugar de A', 19.4, -99.1),
  ('50000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Lugar de B', 19.5, -99.2);
-- Chat entre A (mentor) y B (estudiante) con un mensaje de cada uno.
insert into public.chat_sessions (id, mentor_id, student_id) values
  ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.messages (id, session_id, sender_id, text) values
  ('70000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola B'),
  ('70000000-0000-0000-0000-00000000000b', '60000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola A');

-- Función auxiliar (se revierte con el rollback): filas visibles o 0 si el rol no tiene permiso.
create function public.__t_filas_visibles(tbl regclass) returns int
language plpgsql as $$
declare n int;
begin
  execute format('select count(*) from %s', tbl) into n;
  return n;
exception when insufficient_privilege then
  return 0;
end $$;

select is((select count(*) from public.profiles where id in (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'cccccccc-cccc-cccc-cccc-cccccccccccc','dddddddd-dddd-dddd-dddd-dddddddddddd'))::int, 4,
  'handle_new_user crea un perfil por cada usuario de auth');

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$update public.profiles set name = 'Hackeado' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'B intenta editar el perfil de A sin error (RLS filtra en silencio)');
reset role;
select is((select name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'Ana',
  'el perfil de A no cambió tras el intento de B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$update public.profiles set name = 'Ana Nueva' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'A edita su propio perfil');
select is((select name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'Ana Nueva',
  'el cambio de A en su propio perfil se guardó');
select is((select count(*) from public.profiles where id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','cccccccc-cccc-cccc-cccc-cccccccccccc','dddddddd-dddd-dddd-dddd-dddddddddddd'))::int, 4,
  'un usuario autenticado puede leer los perfiles (lectura abierta a autenticados)');

-- ---------------------------------------------------------------------------
-- user_roles / is_admin
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select is((select public.is_admin()), false, 'A (normal) no es admin');
select is((select count(*) from public.user_roles)::int, 0, 'A no ve ningún rol (ni el del admin)');
select throws_ok($$insert into public.user_roles (user_id, role) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin')$$,
  '42501', null, 'A no puede darse el rol admin insertando en user_roles');
reset role;
select is((select count(*) from public.user_roles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0,
  'A sigue sin rol admin en user_roles');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select is((select public.is_admin()), true, 'C es admin vía user_roles');
select is((select count(*) from public.user_roles where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc')::int, 1,
  'C ve su propio rol');

-- ---------------------------------------------------------------------------
-- posts
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.posts (id, user_id, caption) values ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola')$$,
  'A crea un post propio');
select throws_ok($$insert into public.posts (user_id, caption) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'suplantado')$$,
  '42501', null, 'A no puede crear un post a nombre de B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$update public.posts set caption = 'editado por B' where id = '10000000-0000-0000-0000-000000000001'$$,
  'B intenta editar el post de A sin error');
select lives_ok($$delete from public.posts where id = '10000000-0000-0000-0000-000000000001'$$,
  'B intenta borrar el post de A sin error');
reset role;
select is((select caption from public.posts where id = '10000000-0000-0000-0000-000000000001'), 'hola',
  'el post de A existe y conserva su texto tras los intentos de B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.posts where id = '10000000-0000-0000-0000-000000000002'$$,
  'el admin C borra el post de B (moderación)');
reset role;
select is((select count(*) from public.posts where id = '10000000-0000-0000-0000-000000000002')::int, 0,
  'el post de B fue borrado por el admin');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.posts where id = '10000000-0000-0000-0000-000000000001'$$,
  'A borra su propio post');
reset role;
select is((select count(*) from public.posts where id = '10000000-0000-0000-0000-000000000001')::int, 0,
  'el post de A ya no existe');

-- ---------------------------------------------------------------------------
-- comments + notifications (trigger notify_post_comment)
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.comments (id, post_id, user_id, text) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'buen post')$$,
  'B comenta el post de A');
select is((select count(*) from public.notifications where type = 'post_comment' and content_id = '10000000-0000-0000-0000-000000000003')::int, 0,
  'B no ve la notificación de comentario que se generó para A');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'suplantado')$$,
  '42501', null, 'A no puede comentar a nombre de B');
select is((select count(*) from public.notifications where type = 'post_comment' and content_id = '10000000-0000-0000-0000-000000000003')::int, 1,
  'A (dueño del post) ve su notificación de comentario');
select lives_ok($$delete from public.comments where id = '20000000-0000-0000-0000-000000000001'$$,
  'A intenta borrar el comentario de B sin error (aunque el post es de A)');
reset role;
select is((select count(*) from public.comments where id = '20000000-0000-0000-0000-000000000001')::int, 1,
  'el comentario de B sigue existiendo: solo su autor o un admin lo borran');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.comments where id = '20000000-0000-0000-0000-000000000001'$$,
  'B borra su propio comentario');
reset role;
select is((select count(*) from public.comments where id = '20000000-0000-0000-0000-000000000001')::int, 0,
  'el comentario de B fue borrado');

-- ---------------------------------------------------------------------------
-- forum_questions / forum_answers
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.forum_questions (id, user_id, title) values ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Donde rentar cerca de CU?')$$,
  'A publica una pregunta en el foro');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.forum_questions (user_id, title) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'suplantada')$$,
  '42501', null, 'B no puede publicar una pregunta a nombre de A');
select lives_ok($$delete from public.forum_questions where id = '30000000-0000-0000-0000-000000000001'$$,
  'B intenta borrar la pregunta de A sin error');
select lives_ok($$insert into public.forum_answers (id, question_id, user_id, content) values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cerca del metro')$$,
  'B responde la pregunta de A');
reset role;
select is((select count(*) from public.forum_questions where id = '30000000-0000-0000-0000-000000000001')::int, 1,
  'la pregunta de A sigue existiendo tras el intento de B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.forum_answers (question_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'suplantada')$$,
  '42501', null, 'A no puede responder a nombre de B');
select lives_ok($$delete from public.forum_answers where id = '40000000-0000-0000-0000-000000000001'$$,
  'A intenta borrar la respuesta de B sin error');
reset role;
select is((select count(*) from public.forum_answers where id = '40000000-0000-0000-0000-000000000001')::int, 1,
  'la respuesta de B sigue existiendo tras el intento de A');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.forum_answers where id = '40000000-0000-0000-0000-000000000001'$$,
  'B borra su propia respuesta');
reset role;
select is((select count(*) from public.forum_answers where id = '40000000-0000-0000-0000-000000000001')::int, 0,
  'la respuesta de B fue borrada por su autor');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.forum_questions where id = '30000000-0000-0000-0000-000000000001'$$,
  'A borra su propia pregunta');
reset role;
select is((select count(*) from public.forum_questions where id = '30000000-0000-0000-0000-000000000001')::int, 0,
  'la pregunta de A fue borrada por su autor');

-- ---------------------------------------------------------------------------
-- map_locations
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.map_locations (created_by, title, latitude, longitude) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'falso', 1, 1)$$,
  '42501', null, 'D no puede crear un lugar a nombre de A');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.map_locations where id = '50000000-0000-0000-0000-000000000001'$$,
  'B intenta borrar el lugar de A sin error');
select lives_ok($$update public.map_locations set title = 'robado' where id = '50000000-0000-0000-0000-000000000001'$$,
  'B intenta editar el lugar de A sin error');
reset role;
select is((select title from public.map_locations where id = '50000000-0000-0000-0000-000000000001'), 'Lugar de A',
  'el lugar de A sigue existiendo y sin cambios tras los intentos de B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.map_locations where id = '50000000-0000-0000-0000-000000000001'$$,
  'A (autor) borra su lugar');
reset role;
select is((select count(*) from public.map_locations where id = '50000000-0000-0000-0000-000000000001')::int, 0,
  'el lugar de A fue borrado por su autor');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.map_locations where id = '50000000-0000-0000-0000-000000000002'$$,
  'el admin C borra el lugar de B');
reset role;
select is((select count(*) from public.map_locations where id = '50000000-0000-0000-0000-000000000002')::int, 0,
  'el lugar de B fue borrado por el admin');

-- ---------------------------------------------------------------------------
-- chat: mensajes y participantes (sesión s1 = A mentor, B estudiante)
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select is((select count(*) from public.messages where session_id = '60000000-0000-0000-0000-000000000001')::int, 2,
  'A (participante) lee los 2 mensajes del chat');
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'suplantado')$$,
  '42501', null, 'A no puede enviar un mensaje con el sender_id de B');
select lives_ok($$update public.messages set is_read = true where id = '70000000-0000-0000-0000-00000000000a'$$,
  'A intenta marcar como leído su propio mensaje enviado sin error');
select throws_ok($$update public.messages set text = 'reescrito' where id = '70000000-0000-0000-0000-00000000000b'$$,
  '42501', null, 'A no puede modificar el texto de un mensaje (solo is_read tiene permiso)');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select is((select count(*) from public.messages where session_id = '60000000-0000-0000-0000-000000000001')::int, 2,
  'B (participante) lee los 2 mensajes del chat');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'role', 'authenticated')::text, true);
select is((select count(*) from public.messages where session_id = '60000000-0000-0000-0000-000000000001')::int, 0,
  'D (no participante) no lee mensajes del chat entre A y B');
select is((select count(*) from public.chat_sessions where id = '60000000-0000-0000-0000-000000000001')::int, 0, 'D no ve la sesión de chat entre A y B');
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'intruso')$$,
  '42501', null, 'D no puede escribir en el chat entre A y B');
select lives_ok($$update public.messages set is_read = true where id = '70000000-0000-0000-0000-00000000000a'$$,
  'D intenta marcar como leído un mensaje ajeno sin error');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select is((select count(*) from public.messages where session_id = '60000000-0000-0000-0000-000000000001')::int, 0,
  'el admin C no lee el chat privado si no hay reporte abierto');
reset role;
select is((select is_read from public.messages where id = '70000000-0000-0000-0000-00000000000a'), false,
  'el mensaje de A sigue sin leer: ni el remitente ni un tercero pueden marcarlo');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$update public.messages set is_read = true where id = '70000000-0000-0000-0000-00000000000a'$$,
  'B (destinatario) marca como leído el mensaje de A');
reset role;
select is((select is_read from public.messages where id = '70000000-0000-0000-0000-00000000000a'), true,
  'el mensaje de A quedó leído por su destinatario B');

-- ---------------------------------------------------------------------------
-- reports (cola de moderación) + lectura admin de mensajes reportados
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.reports (id, reporter_id, target_type, target_id, reason) values ('80000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'message', '70000000-0000-0000-0000-00000000000b', 'spam')$$,
  'A reporta un mensaje');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.reports (id, reporter_id, target_type, target_id, reason) values ('80000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'user', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'acoso')$$,
  'B crea un reporte contra un usuario');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'user', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'a nombre de A')$$,
  '42501', null, 'B no puede crear un reporte a nombre de A');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason, status) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'user', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'ya resuelto', 'reviewed')$$,
  '42501', null, 'B no puede crear un reporte ya marcado como revisado');
select is((select count(*) from public.reports where id in ('80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000002'))::int, 1, 'B solo ve su propio reporte, no el de A');
select lives_ok($$update public.reports set status = 'dismissed' where id = '80000000-0000-0000-0000-000000000002'$$,
  'B intenta descartar su propio reporte sin error');
reset role;
select is((select status from public.reports where id = '80000000-0000-0000-0000-000000000002'), 'open',
  'el reporte de B sigue abierto: un usuario normal no lo resuelve');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'role', 'authenticated')::text, true);
select is((select count(*) from public.reports where id in ('80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000002'))::int, 0, 'D no ve reportes ajenos');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select is((select count(*) from public.reports where id in ('80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000002'))::int, 2, 'el admin C ve todos los reportes');
select is((select count(*) from public.messages where id = '70000000-0000-0000-0000-00000000000b')::int, 1,
  'el admin C lee el mensaje reportado (reporte abierto)');
select is((select count(*) from public.messages where id = '70000000-0000-0000-0000-00000000000a')::int, 0,
  'el admin C sigue sin leer los mensajes no reportados');
select lives_ok($$update public.reports set status = 'reviewed', reviewed_by = 'cccccccc-cccc-cccc-cccc-cccccccccccc', reviewed_at = now() where id = '80000000-0000-0000-0000-000000000001'$$,
  'el admin C resuelve el reporte de A');
select is((select count(*) from public.messages where id = '70000000-0000-0000-0000-00000000000b')::int, 0,
  'al cerrar el reporte el admin C vuelve a perder acceso al mensaje');
reset role;
select is((select status from public.reports where id = '80000000-0000-0000-0000-000000000001'), 'reviewed',
  'el reporte de A quedó revisado');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select is((select count(*) from public.reports where id = '80000000-0000-0000-0000-000000000002')::int, 0,
  'A no ve el reporte de B');

-- ---------------------------------------------------------------------------
-- blocks: el bloqueo corta mensajes y nuevas sesiones
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$,
  '42501', null, 'B no puede crear un bloqueo a nombre de A');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$,
  'A bloquea a B');
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sigo escribiendo')$$,
  '42501', null, 'A (quien bloqueó) tampoco puede escribir en el chat con B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select is((select count(*) from public.blocks where blocker_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'B no puede ver que A lo bloqueó');
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'sigo escribiendo')$$,
  '42501', null, 'B (bloqueado) no puede enviar mensajes a A');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$delete from public.blocks where blocker_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and blocked_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  'A desbloquea a B');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ya puedo escribir')$$,
  'sin bloqueo, B vuelve a poder enviar mensajes (el bloqueo era la causa)');
select lives_ok($$insert into public.blocks (blocker_id, blocked_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$,
  'B bloquea a D');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.chat_sessions (mentor_id, student_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$,
  '42501', null, 'D (bloqueado por B) no puede abrir una sesión de chat con B');
select lives_ok($$insert into public.chat_sessions (mentor_id, student_id) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$,
  'D sí puede abrir una sesión con alguien que no lo bloqueó');
select throws_ok($$insert into public.chat_sessions (mentor_id, student_id) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$,
  '42501', null, 'D no puede abrir una sesión haciéndose pasar por el estudiante B');

-- ---------------------------------------------------------------------------
-- push_tokens / push_queue
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[rls-a]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ios')$$,
  'A registra su token de push');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select is((select count(*) from public.push_tokens where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'B no ve los tokens de push de A');
select throws_ok($$insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[rls-b]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ios')$$,
  '42501', null, 'B no puede registrar un token a nombre de A');
select throws_ok($$select * from public.push_queue$$, '42501', null,
  'un usuario autenticado no puede leer push_queue (solo service role)');

-- ---------------------------------------------------------------------------
-- analytics_events
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select lives_ok($$insert into public.analytics_events (name) values ('app_open')$$,
  'A registra un evento propio (user_id por defecto = auth.uid())');
select throws_ok($$insert into public.analytics_events (user_id, name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'app_open')$$,
  '42501', null, 'A no puede registrar eventos a nombre de B');
select is((select count(*) from public.analytics_events where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'A no puede leer los eventos (ni los propios)');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select is((select count(*) from public.analytics_events where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and name = 'app_open')::int, 1, 'el admin C lee los eventos de analítica');

-- ---------------------------------------------------------------------------
-- anon: no lee nada privado ni escribe
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select is(public.__t_filas_visibles('public.profiles'), 0, 'anon no lee profiles');
select is(public.__t_filas_visibles('public.messages'), 0, 'anon no lee messages');
select is(public.__t_filas_visibles('public.reports'), 0, 'anon no lee reports');
select is(public.__t_filas_visibles('public.user_roles'), 0, 'anon no lee user_roles');
select is(public.__t_filas_visibles('public.blocks'), 0, 'anon no lee blocks');
select is(public.__t_filas_visibles('public.notifications'), 0, 'anon no lee notifications');
select is(public.__t_filas_visibles('public.analytics_events'), 0, 'anon no lee analytics_events');
select throws_ok($$insert into public.posts (user_id, caption) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'anon')$$,
  '42501', null, 'anon no puede crear posts');
select throws_ok($$select public.is_admin()$$, '42501', null, 'anon no puede ejecutar is_admin()');

-- ---------------------------------------------------------------------------
-- Helpers de RLS en private (20261220000027_rls_helpers_private.sql)
-- ---------------------------------------------------------------------------
reset role;
select has_function('private', 'is_admin', array[]::text[], 'private.is_admin() existe');
select has_function('private', 'is_blocked_pair', array['uuid', 'uuid'], 'private.is_blocked_pair(uuid, uuid) existe');
select has_function('private', 'is_chat_participant', array['uuid'], 'private.is_chat_participant(uuid) existe');
select hasnt_function('public', 'is_blocked_pair', array['uuid', 'uuid'], 'public.is_blocked_pair ya no existe');
select hasnt_function('public', 'is_chat_participant', array['uuid'], 'public.is_chat_participant ya no existe');
select is_definer('private', 'is_admin', array[]::text[], 'private.is_admin() es security definer');
select is_definer('private', 'is_blocked_pair', array['uuid', 'uuid'], 'private.is_blocked_pair es security definer');
select is_definer('private', 'is_chat_participant', array['uuid'], 'private.is_chat_participant es security definer');
select isnt_definer('public', 'is_admin', array[]::text[], 'el wrapper public.is_admin() es security invoker');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname in ('is_admin', 'is_blocked_pair', 'is_chat_participant')
              and p.proconfig::text like '%search_path%'), 3,
  'los tres helpers conservan search_path fijo');
select ok(has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated tiene USAGE en private (las políticas lo necesitan)');
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon no tiene USAGE en private');
select ok(not has_function_privilege('anon', 'public.is_admin()', 'EXECUTE'), 'anon no ejecuta el wrapper public.is_admin()');
select ok(has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE'), 'authenticated ejecuta el wrapper public.is_admin()');
select ok(not has_function_privilege('anon', 'private.is_admin()', 'EXECUTE'), 'anon no ejecuta private.is_admin()');
select ok(not has_function_privilege('authenticated', 'private.filter_normalize(text)', 'EXECUTE'),
  'authenticated no ejecuta los helpers internos del filtro en private');

-- admin_list_users (llamaba public.is_admin() por nombre) sigue autorizando solo a admins
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select cmp_ok((select count(*)::int from public.admin_list_users()), '>=', 4, 'admin_list_users funciona para el admin C');
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select throws_ok($$select * from public.admin_list_users()$$, '42501', null, 'admin_list_users rechaza a un usuario normal');
reset role;

select * from finish();
rollback;
