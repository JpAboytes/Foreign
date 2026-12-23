-- Solo la base de datos crea notificaciones (20261223000032_notificaciones_solo_servidor.sql).
--   A = aaaaaaaa-... y B = bbbbbbbb-... (normales), C = cccccccc-... (admin).
-- Los avisos de reportes se prueban en report_admin_notifications.test.sql.
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'avisos-a@test.invalid', '{"name":"Ana","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'avisos-b@test.invalid', '{"name":"Beto","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'avisos-c@test.invalid', '{"name":"Carla Admin","terms_version":"2026-10"}'::jsonb, now(), now());
insert into public.user_roles (user_id, role) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin');

-- Contenido de A
insert into public.posts (id, user_id, caption) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'post de A');
insert into public.forum_questions (id, user_id, title) values
  ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pregunta de A');
insert into public.forum_answers (id, question_id, user_id, content) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'respuesta de A');

-- Avisos de un tipo que B le generó a A.
create function public.__avisos(p_type text, p_to text default 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                                p_from text default 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
returns int language sql security definer set search_path = '' as $$
  select count(*)::int from public.notifications
   where type = p_type and user_id = p_to::uuid and from_user_id = p_from::uuid
$$;

-- ---------------------------------------------------------------------------
-- 1) Nadie inserta avisos desde un cliente
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.notifications (user_id, from_user_id, type, content_text)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'raite_trip_cancelled', 'Tu viaje fue cancelado')$$,
  '42501', null, 'B no puede mandarle a A un aviso falso en su propio nombre');
select throws_ok($$insert into public.notifications (user_id, from_user_id, type, content_text)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'report_created', 'Te reportaron')$$,
  '42501', null, 'B no puede mandarle a A un aviso a nombre de otra persona');
select throws_ok($$insert into public.notifications (user_id, from_user_id, type)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'post_like')$$,
  '42501', null, 'B tampoco puede crearse avisos a sí mismo');
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.notifications (user_id, from_user_id, type, content_text)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'report_created', 'x')$$,
  '42501', null, 'un admin tampoco inserta avisos desde la app');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$insert into public.notifications (user_id, from_user_id, type)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'post_like')$$,
  '42501', null, 'sin sesión no se insertan avisos');
reset role;
select is((select count(*) from public.notifications where user_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'))::int, 0,
  'ningún intento dejó un aviso');
select is((select count(*) from public.push_queue where user_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'))::int, 0,
  'ningún intento encoló un push');

-- ---------------------------------------------------------------------------
-- 2) Las acciones reales siguen avisando, hechas por usuarios normales
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);

insert into public.post_likes (post_id, user_id) values ('10000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(public.__avisos('post_like'), 1, 'like a una publicación avisa a su autor');

insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'buen post');
select is(public.__avisos('post_comment'), 1, 'comentario en una publicación avisa a su autor');

insert into public.forum_answers (question_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'respuesta de B');
select is(public.__avisos('forum_question_comment'), 1, 'respuesta en el foro avisa a quien preguntó');

insert into public.forum_answer_likes (answer_id, user_id) values ('40000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(public.__avisos('forum_answer_like'), 1, 'like a una respuesta avisa a su autor');

insert into public.forum_answer_comments (answer_id, user_id, content) values ('40000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gracias');
select is(public.__avisos('forum_answer_comment'), 1, 'comentario en una respuesta avisa a su autor');

insert into public.chat_sessions (id, mentor_id, student_id) values ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola');
select is(public.__avisos('chat_message'), 1, 'mensaje de chat avisa a la otra persona');

insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.__avisos('friend_request'), 1, 'solicitud de amistad avisa a quien la recibe');

select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
update public.friendships set status = 'accepted'
 where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and addressee_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is(public.__avisos('friend_accepted', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'solicitud aceptada avisa a quien la mandó');

select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
insert into public.raite_requests (requester_id, to_lat, to_lng, recipients)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 32.5, -116.9, array['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa']::uuid[]);
select is(public.__avisos('raite_request'), 1, 'pedir raite avisa al amigo');

select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select public.accept_raite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(public.__avisos('raite_accepted', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'aceptar el raite avisa a quien lo pidió');

reset role;
select is((select count(*) from public.push_queue where user_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'))::int, 10,
  'cada aviso real encola su push');

-- ---------------------------------------------------------------------------
-- 3) Cada quien sigue leyendo, marcando y borrando solo los suyos
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);
select is((select count(*) from public.notifications)::int, 8, 'A lee sus 8 avisos');
select lives_ok($$update public.notifications set read = true where type = 'post_like'$$, 'A marca un aviso como leído');
select is((select read from public.notifications where type = 'post_like'), true, 'el aviso quedó leído');
select lives_ok($$delete from public.notifications where type = 'post_like'$$, 'A borra un aviso suyo');
select is(public.__avisos('post_like'), 0, 'el aviso ya no existe');

select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'role', 'authenticated')::text, true);
select is((select count(*) from public.notifications where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'B no lee los avisos de A');
update public.notifications set content_text = 'falso' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
reset role;
select is((select count(*) from public.notifications where content_text = 'falso')::int, 0, 'B no edita los avisos de A');
set local role authenticated;
select throws_ok($$update public.notifications set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  '42501', null, 'B no puede pasarle a A un aviso suyo');

reset role;
select * from finish();
rollback;
