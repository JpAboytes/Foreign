-- Lo que un admin borra desde «Reportes»: comentarios, preguntas y respuestas del foro de otra persona.
-- (Publicaciones y lugares: rls_dos_usuarios.test.sql.)
--   A = aaaaaaaa-... (autor), B = bbbbbbbb-... (sin permisos), C = cccccccc-... (admin).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(3);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reportado-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Caro')) as u(id, name);
insert into public.user_roles (user_id, role) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin');
insert into public.posts (id, user_id, caption) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hola');
insert into public.comments (id, post_id, user_id, text) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'reportado');
insert into public.forum_questions (id, user_id, title) values
  ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'con respuesta reportada'),
  ('30000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'reportada');
insert into public.forum_answers (id, question_id, user_id, content) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'reportada');

-- Intenta borrar los tres como p_uid.
create function public.__borra(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  delete from public.comments where id = '20000000-0000-0000-0000-000000000001';
  delete from public.forum_answers where id = '40000000-0000-0000-0000-000000000001';
  delete from public.forum_questions where id = '30000000-0000-0000-0000-000000000002';
end;
$$;
create function public.__quedan() returns text language sql as $$
  select (select count(*) from public.comments where id = '20000000-0000-0000-0000-000000000001') || ',' ||
         (select count(*) from public.forum_answers where id = '40000000-0000-0000-0000-000000000001') || ',' ||
         (select count(*) from public.forum_questions where id = '30000000-0000-0000-0000-000000000002')
$$;

set local role authenticated;
select public.__borra('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
reset role;
select is(public.__quedan(), '1,1,1', 'quien no es admin no borra contenido ajeno');

set local role authenticated;
select public.__borra('cccccccc-cccc-cccc-cccc-cccccccccccc');
reset role;
select is(public.__quedan(), '0,0,0', 'un admin borra el comentario, la respuesta y la pregunta reportados');
select is((select count(*) from public.forum_questions where id = '30000000-0000-0000-0000-000000000001')::int, 1,
  'borrar la respuesta no borra la pregunta');

select * from finish();
rollback;
