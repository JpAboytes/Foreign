-- Las fechas del foro las pone el servidor (20261226000046_fechas_del_servidor_foro.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'fecha-foro@test.invalid', jsonb_build_object('name', 'Ana', 'terms_version', '2026-10'), now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

insert into public.forum_questions (id, user_id, title, created_at) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Zyxwv futura', '2099-01-01'),
  ('10000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Zyxwv pasada', '2000-01-01');
insert into public.forum_answers (id, question_id, user_id, content, created_at) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'futura', '2099-01-01'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pasada', '2000-01-01');
insert into public.forum_answer_comments (id, answer_id, user_id, content, created_at) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'futuro', '2099-01-01'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pasado', '2000-01-01');

-- now() es la misma en toda la transacción, así que la fecha del servidor se compara exacta.
select is((select created_at from public.forum_questions where id = '10000000-0000-0000-0000-000000000001'), now(), 'una pregunta no se puede fechar en el futuro');
select is((select created_at from public.forum_questions where id = '10000000-0000-0000-0000-000000000002'), now(), 'ni en el pasado');
select is((select created_at from public.forum_answers where id = '20000000-0000-0000-0000-000000000001'), now(), 'una respuesta no se puede fechar en el futuro');
select is((select created_at from public.forum_answers where id = '20000000-0000-0000-0000-000000000002'), now(), 'ni en el pasado');
select is((select created_at from public.forum_answer_comments where id = '30000000-0000-0000-0000-000000000001'), now(), 'un comentario de respuesta no se puede fechar en el futuro');
select is((select created_at from public.forum_answer_comments where id = '30000000-0000-0000-0000-000000000002'), now(), 'ni en el pasado');

-- Las versiones instaladas publican sin mandar la fecha.
select lives_ok($$insert into public.forum_questions (id, user_id, title) values
  ('10000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin fecha')$$, 'una pregunta sin fecha se publica');
select lives_ok($$insert into public.forum_answers (id, question_id, user_id, content) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sin fecha')$$, 'una respuesta sin fecha se publica');
select lives_ok($$insert into public.forum_answer_comments (answer_id, user_id, content) values
  ('20000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sin fecha')$$, 'un comentario sin fecha se publica');

reset role;
update public.forum_questions set created_at = '2026-01-01' where id = '10000000-0000-0000-0000-000000000002';
select is((select created_at from public.forum_questions where id = '10000000-0000-0000-0000-000000000002'), '2026-01-01'::timestamptz, 'el servidor sí puede fijar una fecha');

-- Como now() no avanza dentro de la transacción, la pregunta «posterior» la fecha postgres un minuto después.
insert into public.forum_questions (id, user_id, title, created_at) values
  ('10000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Zyxwv posterior', now() + interval '1 minute');
select is((select created_at from public.forum_questions where id = '10000000-0000-0000-0000-000000000004'), now() + interval '1 minute', 'el servidor también al insertar');

set local role authenticated;
select results_eq(
  $$select id from public.search_forum('zyxwv') limit 1$$,
  $$values ('10000000-0000-0000-0000-000000000004'::uuid)$$,
  'la pregunta con fecha falsa no queda por encima de una posterior'
);

select * from finish();
rollback;
