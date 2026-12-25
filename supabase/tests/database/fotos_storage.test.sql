-- Subir, reemplazar y borrar fotos (20261224000038_leer_fotos_propias.sql). A y B son usuarios; C es admin.
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fotos-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Caro')) as u(id, name);
insert into public.user_roles (user_id, role) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin');

create function public.__como(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
-- Subir con upsert: reemplaza la fila si existe o la crea, y la lee de vuelta. Sin `on conflict` porque el índice único de
-- storage.objects cambia según la versión de Storage.
create function public.__subir(p_bucket text, p_name text) returns void language plpgsql as $$
declare v_id uuid;
begin
  update storage.objects set updated_at = now() where bucket_id = p_bucket and name = p_name returning id into v_id;
  if v_id is null then
    insert into storage.objects (bucket_id, name) values (p_bucket, p_name) returning id into v_id;
  end if;
end $$;
create function public.__fotos(p_bucket text) returns int language sql as $$
  select count(*)::int from storage.objects where bucket_id = p_bucket;
$$;
-- Storage bloquea borrar por SQL; con esta marca se prueba la misma política que usa remove().
create function public.__borrar(p_bucket text, p_name text) returns int language plpgsql as $$
declare n int;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = p_bucket and name = p_name;
  get diagnostics n = row_count;
  return n;
end $$;

set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select lives_ok($$select public.__subir('avatars', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/avatar.jpg')$$, 'A sube su foto de perfil');
select lives_ok($$select public.__subir('avatars', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/avatar.jpg')$$, 'y puede reemplazarla');
select lives_ok($$select public.__subir('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1.jpg')$$, 'A sube la foto de una publicación');
select lives_ok($$select public.__subir('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/map/2.jpg')$$, 'A sube la foto de un lugar');
select is(public.__fotos('post-images'), 2, 'A ve sus fotos');

select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select throws_ok($$select public.__subir('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/nueva.jpg')$$, '42501', null, 'B no sube a la carpeta de A');
select throws_ok($$select public.__subir('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1.jpg')$$, '42501', null, 'B no reemplaza una foto de A');
select throws_ok($$select public.__subir('avatars', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/avatar.jpg')$$, '42501', null, 'ni su foto de perfil');
select is(public.__fotos('avatars') + public.__fotos('post-images'), 0, 'B no puede listar las fotos de A');
select is(public.__borrar('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1.jpg'), 0, 'B no borra fotos de A');

select public.__como('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(public.__borrar('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1.jpg'), 1, 'un admin borra la foto de una publicación');
select is(public.__fotos('avatars'), 0, 'un admin no lista fotos de perfil ajenas');

select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.__borrar('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/map/2.jpg'), 1, 'A borra una foto suya');
select is(public.__borrar('avatars', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/avatar.jpg'), 1, 'y su foto de perfil');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.__fotos('avatars') + public.__fotos('post-images'), 0, 'sin sesión no se listan fotos');
select throws_ok($$select public.__subir('post-images', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1.jpg')$$, '42501', null, 'sin sesión no se suben fotos');

select * from finish();
rollback;
