-- La vista previa del chat la pone el servidor (20261225000041_vista_previa_del_servidor.sql).
-- Cómo correrlas: ver supabase/tests/README.md
--   A = aaaaaaaa-... (estudiante), B = bbbbbbbb-... (mentor), D = dddddddd-... (ajeno)

begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'previa-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Dani')) as u(id, name);

-- Sesión con actividad de ayer, para distinguir qué fecha queda.
insert into public.chat_sessions (id, mentor_id, student_id, last_message, last_message_at) values
  ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'viejo', now() - interval '1 day');

-- to_regprocedure devuelve null si la función no existe: la aserción falla sin abortar el archivo.
select ok(not has_function_privilege('authenticated', to_regprocedure('private.set_chat_preview_from_message()'), 'execute')
      and not has_function_privilege('anon', to_regprocedure('private.set_chat_preview_from_message()'), 'execute'),
  'nadie puede llamar la función de la vista previa');

-- Enviar basta: sin update del cliente.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
insert into public.messages (session_id, sender_id, text) values
  ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola Beto');
select is((select last_message from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), 'hola Beto', 'enviar actualiza el texto');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), now(), 'y la fecha');

-- La app instalada: insert y luego update, ahora como B.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select lives_ok($$insert into public.messages (session_id, sender_id, text) values ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'qué onda')$$,
  'la app instalada envía el mensaje');
select lives_ok($$update public.chat_sessions set last_message = 'qué onda', last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001'$$,
  'y su update no da error');
select is((select last_message from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), 'qué onda', 'queda el texto del mensaje');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), now(), 'con la hora del servidor');

-- Un participante no puede falsear la vista previa ni subir o bajar la conversación.
reset role;
update public.chat_sessions set last_message_at = now() - interval '1 hour' where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select lives_ok($$update public.chat_sessions set last_message = 'nadie escribió esto' where id = '20000000-0000-0000-0000-000000000001'$$,
  'cambiar solo el texto no da error');
select lives_ok($$update public.chat_sessions set last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001'$$,
  'cambiar solo la fecha tampoco');
select is((select last_message from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), 'qué onda', 'un participante no falsea el texto');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), now() - interval '1 hour', 'ni mueve la fecha');

-- Sesión nueva con mensaje inicial, como startChatSession.
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select lives_ok($$insert into public.chat_sessions (id, mentor_id, student_id, last_message) values ('20000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'primer mensaje')$$,
  'se crea la sesión con mensaje inicial');
select is((select last_message from public.chat_sessions where id = '20000000-0000-0000-0000-000000000002'), 'primer mensaje', 'con su vista previa');

-- Un tercero no cambia nada.
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('20000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'intruso')$$,
  '42501', null, 'un tercero no envía mensajes');
update public.chat_sessions set last_message = 'intruso', last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select (last_message, last_message_at)::text from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'),
  ('qué onda'::text, now() - interval '1 hour')::text, 'ni cambia la vista previa');

-- Sin sesión.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$update public.chat_sessions set last_message = 'anónimo' where id = '20000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'sin sesión no se actualiza');

-- A bloquea a B: ni el bloqueado ni quien bloqueó cambian nada.
reset role;
insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'sigo aquí')$$,
  '42501', null, 'el bloqueado no envía');
update public.chat_sessions set last_message = 'sigo aquí', last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select (last_message, last_message_at)::text from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'),
  ('qué onda'::text, now() - interval '1 hour')::text, 'ni cambia la vista previa');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok($$insert into public.messages (session_id, sender_id, text) values ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'y yo')$$,
  '42501', null, 'quien bloqueó tampoco envía');
update public.chat_sessions set last_message = 'y yo', last_message_at = '2099-01-01' where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select (last_message, last_message_at)::text from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'),
  ('qué onda'::text, now() - interval '1 hour')::text, 'ni cambia la vista previa');

-- El servidor sí puede.
set local role service_role;
update public.chat_sessions set last_message = 'mantenimiento', last_message_at = now() - interval '1 minute' where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select (last_message, last_message_at)::text from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'),
  ('mantenimiento'::text, now() - interval '1 minute')::text, 'el servidor sí fija la vista previa');

-- Un mensaje con fecha anterior (solo el servidor puede fecharlo) no pisa el último.
insert into public.messages (session_id, sender_id, text, created_at) values
  ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'atrasado', now() - interval '2 days');
select is((select last_message from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), 'mantenimiento', 'un mensaje anterior no pisa el texto');
select is((select last_message_at from public.chat_sessions where id = '20000000-0000-0000-0000-000000000001'), now() - interval '1 minute', 'ni la fecha');

select * from finish();
rollback;
