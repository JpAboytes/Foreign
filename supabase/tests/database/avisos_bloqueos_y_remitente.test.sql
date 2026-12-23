-- Avisos entre personas bloqueadas, solicitudes de raite repetidas y remitente del push
-- (20261223000033_avisos_bloqueos_y_remitente.sql).
--   A = aaaaaaaa-... (dueña del contenido), B = bbbbbbbb-... (bloqueado por A), C = cccccccc-... (admin que bloqueó a B),
--   D = dddddddd-... (amigo de A, sin bloqueos).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bloq-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Carla Admin'), ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Dani')) as u(id, name);
insert into public.user_roles (user_id, role) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin');

insert into public.posts (id, user_id, caption) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'post de A'),
  ('10000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'post de B');
insert into public.forum_questions (id, user_id, title) values
  ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pregunta de A');
insert into public.forum_answers (id, question_id, user_id, content) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'respuesta de A');
insert into public.friendships (requester_id, addressee_id, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'accepted');
insert into public.blocks (blocker_id, blocked_id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

create function public.__como(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
-- Push en cola para A de un tipo, como «título | cuerpo»; null si no hay.
create function public.__push(p_type text, p_to text default 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
returns text language sql security definer set search_path = '' as $$
  select string_agg(title || ' | ' || body, ' ## ') from public.push_queue where user_id = p_to::uuid and data ->> 'type' = p_type
$$;
delete from public.push_queue;
delete from public.notifications;

-- ---------------------------------------------------------------------------
-- 1) Bloqueos
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select lives_ok($$insert into public.post_likes (post_id, user_id) values ('10000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'B, bloqueado, da like sin ver un error');
select lives_ok($$insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola')$$, 'comenta sin ver un error');
select lives_ok($$insert into public.forum_answers (question_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola')$$, 'responde en el foro sin ver un error');
select lives_ok($$insert into public.forum_answer_likes (answer_id, user_id) values ('40000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'da like a una respuesta sin ver un error');
select lives_ok($$insert into public.forum_answer_comments (answer_id, user_id, content) values ('40000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hola')$$, 'comenta una respuesta sin ver un error');
select lives_ok($$insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'manda solicitud sin ver un error');
reset role;
select is((select count(*) from public.notifications where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'A no recibe ningún aviso de B');
select is((select count(*) from public.push_queue where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 0, 'A no recibe ningún push de B');

set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into public.post_likes (post_id, user_id) values ('10000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
reset role;
select is((select count(*) from public.notifications where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')::int, 0, 'tampoco le llegan a B avisos de A');

set local role authenticated;
select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.reports (reporter_id, target_type, target_id, reason) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'post', 'x', 'motivo');
reset role;
select is(public.__push('report_created', 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 'Nueva notificación | Nuevo reporte de una publicación pendiente de revisión',
  'el reporte llega al admin aunque haya bloqueado a quien reporta, sin decir quién fue');

insert into public.notifications (user_id, from_user_id, type, content_text)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'raite_trip_cancelled', 'Se canceló el raite');
select is(public.__push('raite_trip_cancelled', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 'Nueva notificación | Se canceló el raite',
  'un aviso del sistema llega y conserva el título general');

-- ---------------------------------------------------------------------------
-- 2) Solicitud de raite con el mismo amigo repetido
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__como('dddddddd-dddd-dddd-dddd-dddddddddddd');
select lives_ok($$insert into public.raite_requests (requester_id, to_lat, to_lng, recipients)
  values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 32.5, -116.9, array_fill('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, array[50]))$$,
  'D pide raite con A repetida 50 veces');
reset role;
select is((select count(*) from public.notifications where type = 'raite_request' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')::int, 1, 'A recibe un solo aviso');
select is(public.__push('raite_request'), 'Solicitud de raite | Dani necesita un raite', 'y un solo push');

-- ---------------------------------------------------------------------------
-- 3) El push dice quién y qué
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.accept_raite('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(public.__push('raite_accepted', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 'Solicitud de raite aceptada | Ana', 'push de raite aceptado');

select public.__como('dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'Tu viaje fue cancelado');
select is(public.__push('post_comment'), 'Comentario en tu publicación | Dani: Tu viaje fue cancelado', 'un comentario ya no parece aviso de la app');
insert into public.post_likes (post_id, user_id) values ('10000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(public.__push('post_like'), 'Me gusta en tu publicación | Dani', 'push de like');
insert into public.forum_answers (question_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'cerca del campus');
select is(public.__push('forum_question_comment'), 'Respuesta a tu pregunta | Dani: cerca del campus', 'push de respuesta en el foro');
insert into public.forum_answer_likes (answer_id, user_id) values ('40000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(public.__push('forum_answer_like'), 'Me gusta en tu respuesta | Dani', 'push de like a una respuesta');
insert into public.forum_answer_comments (answer_id, user_id, content) values ('40000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'gracias');
select is(public.__push('forum_answer_comment'), 'Comentario en tu respuesta | Dani: gracias', 'push de comentario a una respuesta');
insert into public.chat_sessions (id, mentor_id, student_id) values ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'hola');
select is(public.__push('chat_message'), 'Nuevo mensaje | Dani: hola', 'push de mensaje');
insert into public.friendships (requester_id, addressee_id) values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__push('friend_request', 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 'Solicitud de amistad | Dani', 'push de solicitud de amistad');
select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
update public.friendships set status = 'accepted' where requester_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd' and addressee_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select is(public.__push('friend_accepted', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 'Solicitud de amistad aceptada | Carla Admin', 'push de solicitud aceptada');

reset role;
update public.profiles set name = '' where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
insert into public.notifications (user_id, from_user_id, type) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'post_like');
select is(public.__push('post_like', 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 'Me gusta en tu publicación | Alguien', 'sin nombre en el perfil dice «Alguien»');

-- ---------------------------------------------------------------------------
-- 4) Nombre de perfil: 60 caracteres y una línea, también en los avisos
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__como('dddddddd-dddd-dddd-dddd-dddddddddddd');
select lives_ok($$update public.profiles set name = E'  Tu viaje\n\n\nfue\u2028cancelado. ' || repeat('x', 1000) where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'$$,
  'guardar un nombre larguísimo no da error');
select is((select name from public.profiles where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), rpad('Tu viaje fue cancelado. ', 60, 'x'),
  'queda en una línea y con 60 caracteres');
update public.profiles set name = 'María José Ñúñez' where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
select is((select name from public.profiles where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 'María José Ñúñez', 'un nombre normal no cambia');
reset role;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bloq-e@test.invalid',
   jsonb_build_object('full_name', repeat('é', 90)), now(), now());
select is((select name from public.profiles where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'), repeat('é', 60), 'el alta con un nombre largo funciona y lo recorta');

-- Lugares de raite con las funciones reales, un conductor y un pasajero con el nombre más largo posible.
update public.profiles set name = repeat('x', 1000) where id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.university_verifications (user_id, email, university) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@cetys.edu.mx', 'CETYS'), ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'd@cetys.edu.mx', 'CETYS');
insert into public.adult_confirmations (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), ('dddddddd-dddd-dddd-dddd-dddddddddddd');
delete from public.push_queue;
set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.publish_raite('Campus', repeat('z', 80), now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'ok', 'A publica un raite');
select public.__como('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is((select public.request_raite_seat(id) ->> 'status' from public.raites where driver_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'ok', 'D pide lugar');
select is(public.__push('raite_seat_requested'), 'Solicitud de lugar en tu raite | ' || repeat('x', 60) || ' pidió un lugar en tu raite a ' || repeat('z', 80),
  'pedir lugar: la frase y el destino se ven completos');
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is((select public.respond_raite_seat(id, 'dddddddd-dddd-dddd-dddd-dddddddddddd', false) ->> 'status' from public.raites where driver_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'ok', 'A rechaza');
select is(public.__push('raite_seat_rejected', 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 'Lugar no disponible | ' || repeat('x', 60) || ' no pudo darte lugar en su raite a ' || repeat('z', 80),
  'rechazar lugar: igual, y es la frase más larga');

select * from finish();
rollback;
