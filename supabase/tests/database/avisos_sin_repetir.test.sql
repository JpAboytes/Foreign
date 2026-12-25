-- Prueba 20261225000042_avisos_sin_repetir.sql: repetir un «me gusta» o una solicitud no repite el aviso ni el push.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.invalid'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.invalid'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'd@test.invalid');
insert into public.posts (id, user_id, caption) values
  ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'uno'),
  ('11111111-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dos');
insert into public.forum_questions (id, user_id, title) values
  ('22222222-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pregunta');
insert into public.forum_answers (id, question_id, user_id, content) values
  ('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'respuesta');

create function pg_temp.avisos(p_type text, p_from uuid) returns integer language sql as $$
  select count(*)::int from public.notifications
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and type = p_type and from_user_id = p_from
$$;
create function pg_temp.push(p_type text) returns integer language sql as $$
  select count(*)::int from public.push_queue
   where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and data ->> 'type' = p_type
$$;

-- B da, quita y vuelve a dar «me gusta».
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
delete from public.post_likes where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select lives_ok($$insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'volver a dar «me gusta» no da error');
select is((select count(*)::int from public.post_likes where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1, 'el «me gusta» se guarda');
insert into public.forum_answer_likes (answer_id, user_id) values ('33333333-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
delete from public.forum_answer_likes where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
insert into public.forum_answer_likes (answer_id, user_id) values ('33333333-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
delete from public.friendships where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
reset role;

select is(pg_temp.avisos('post_like', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1, 'un solo aviso de «me gusta»');
select is(pg_temp.push('post_like'), 1, 'y un solo push');
select is(pg_temp.avisos('forum_answer_like', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1, 'un solo aviso de «me gusta» en el foro');
select is(pg_temp.avisos('friend_request', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1, 'un solo aviso de solicitud');
select is(pg_temp.push('friend_request'), 1, 'y un solo push de solicitud');
select is((select status from public.friendships where requester_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 'pending', 'la solicitud nueva sigue ahí');

-- Otra publicación u otra persona sí avisan.
insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is(pg_temp.avisos('post_like', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 2, 'otra publicación sí avisa');
insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(pg_temp.avisos('post_like', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 1, 'otra persona sí avisa');

-- Dos comentarios iguales siempre avisan.
insert into public.comments (post_id, user_id, text) values
  ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola'),
  ('11111111-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola');
select is(pg_temp.avisos('post_comment', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 2, 'cada comentario avisa');

-- Leerlo no lo reinicia; a las 24 horas sí.
update public.notifications set read = true where type = 'post_like';
delete from public.post_likes where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(pg_temp.avisos('post_like', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 1, 'ya leído tampoco se repite');
update public.notifications set created_at = now() - interval '25 hours' where type = 'post_like';
delete from public.post_likes where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
insert into public.post_likes (post_id, user_id) values ('11111111-0000-4000-8000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(pg_temp.avisos('post_like', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 2, 'después de 24 horas vuelve a avisar');

select ok(not has_function_privilege('authenticated', 'private.skip_repeated_notification()', 'execute'), 'los clientes no pueden llamar la función');
select * from finish();
rollback;
