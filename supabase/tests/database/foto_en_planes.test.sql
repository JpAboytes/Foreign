-- Foto en los planes (20261225000043).
--   a = organiza; b = amigo de A, mismo campus; c = mismo campus, sin amigos; d = otro campus; 6 = admin de otro campus;
--   7 = cuenta anónima del mismo campus.
begin;
-- Storage solo deja borrar filas por SQL con esto; la API lo pone por su cuenta.
set local storage.allow_delete_query = 'true';
create extension if not exists pgtap with schema extensions;
select plan(26);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000043')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated', 'is_anonymous', l = '7')::text, true)$$;
create function public.__foto(l text, n text) returns text language sql immutable as $$select public.__uid(l)::text || '/' || n || '.jpg'$$;
create function public.__publica(p_foto text, p_vis text default 'campus') returns jsonb language sql as
  $$select public.publish_plan('Tacos', 'food', 'Centro', now() + interval '2 days', 'America/Tijuana', 5, p_vis, '', p_foto)$$;
create temp table planes (n text primary key, id uuid);
grant all on planes to public;
create function public.__edita(p_n text, p_foto text) returns text language sql as
  $$select public.update_plan((select id from planes where n = p_n), 'Tacos', 'food', 'Centro', now() + interval '2 days', 'America/Tijuana', 5, 'campus', '', p_foto) ->> 'status'$$;
create function public.__guardada(p_n text) returns text language sql security definer as
  $$select photo_path from public.plans where id = (select id from planes where n = p_n)$$;
create function public.__ve() returns int language sql as
  $$select count(*)::int from storage.objects where bucket_id = 'plan-photos'$$;

insert into public.universities (short_name, name) values ('UPX', 'Uni de prueba');
insert into public.campuses (id, university, short_name, campus, city, state, latitude, longitude) values
  (public.__uid('8'), 'Uni de prueba', 'UPX', 'Uno', 'X', 'X', 0, 0), (public.__uid('9'), 'Uni de prueba', 'UPX', 'Dos', 'X', 'X', 0, 0);
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'foto-' || l || '@test.invalid',
       jsonb_build_object('name', 'Persona', 'campus_id', public.__uid(case when l in ('d', '6') then '9' else '8' end)), now(), now()
  from unnest(array['a', 'b', 'c', 'd', '6', '7']) as l;
insert into public.user_roles (user_id, role) values (public.__uid('6'), 'admin');
insert into public.adult_confirmations (user_id) values (public.__uid('a'));
insert into public.friendships (requester_id, addressee_id, status) values (public.__uid('a'), public.__uid('b'), 'accepted');

select is((select public from storage.buckets where id = 'plan-photos'), false, 'el bucket es privado');
select is(has_function_privilege('anon', 'public.publish_plan(text, text, text, timestamptz, text, int, text, text, text)', 'execute'), false, 'sin sesión no se publica');
select is(has_function_privilege('anon', 'public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text, text)', 'execute'), false, 'ni se edita');

-- Subir
set local role authenticated;
select public.__as('a');
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id)
  select 'plan-photos', public.__foto('a', n), public.__uid('a')::text from unnest(array['campus', 'amigos', 'suelta']) as n$$, 'A sube fotos a su carpeta');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('plan-photos', public.__foto('b', 'x'))$$, '42501', null, 'pero no a la de otra persona');
select public.__as('7');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('plan-photos', public.__foto('7', 'x'))$$, '42501', null, 'una cuenta anónima no sube fotos');

-- Publicar
select public.__as('a');
select is(public.__publica(public.__foto('b', 'x')) ->> 'status', 'invalid_photo', 'no se publica con la foto de otra persona');
select is(public.__publica('https://ejemplo.com/x.jpg') ->> 'status', 'invalid_photo', 'ni con un enlace');
insert into planes select 'campus', (public.__publica(public.__foto('a', 'campus')) ->> 'id')::uuid;
insert into planes select 'amigos', (public.__publica(public.__foto('a', 'amigos'), 'friends') ->> 'id')::uuid;
insert into planes select 'sin foto', (public.publish_plan('Tacos', 'food', 'Centro', now() + interval '2 days', 'America/Tijuana', 5) ->> 'id')::uuid;
select is(public.__guardada('campus'), public.__foto('a', 'campus'), 'guarda la foto');
select ok((select id is not null from planes where n = 'sin foto') and public.__guardada('sin foto') is null, 'la foto es opcional');

-- Quién la ve
select is(public.__ve(), 3, 'A ve las suyas');
select public.__as('b');
select is(public.__ve(), 2, 'su amigo, las de los dos planes');
select public.__as('c');
select results_eq($$select name from storage.objects where bucket_id = 'plan-photos'$$, $$values (public.__foto('a', 'campus'))$$, 'alguien del campus, solo la del plan del campus');
select is_empty($$delete from storage.objects where bucket_id = 'plan-photos' returning name$$, 'y no la puede borrar');
select public.__as('d');
select is(public.__ve(), 0, 'de otro campus, ninguna');
select public.__as('6');
select is(public.__ve(), 0, 'un admin no ve la de un plan sin reporte');
select public.__as('c');
insert into public.reports (reporter_id, target_type, target_id, reason)
select public.__uid('c'), 'plan', id::text, 'Foto ofensiva' from planes where n = 'campus';
select public.__as('6');
select results_eq($$select name from storage.objects where bucket_id = 'plan-photos'$$, $$values (public.__foto('a', 'campus'))$$, 'con un reporte abierto sí, solo esa');

-- Editar
select public.__as('a');
select is(public.__edita('campus', public.__foto('b', 'x')), 'invalid_photo', 'al editar tampoco se usa la de otra persona');
select is(public.update_plan((select id from planes where n = 'campus'), 'Tacos', 'food', 'Centro', now() + interval '2 days', 'America/Tijuana', 5, 'campus') ->> 'status', 'ok', 'una app sin fotos puede editar');
select is(public.__guardada('campus'), public.__foto('a', 'campus'), 'y no borra la foto');
select is(public.__edita('campus', public.__foto('a', 'suelta')), 'ok', 'se puede cambiar');
select public.__as('c');
select results_eq($$select name from storage.objects where bucket_id = 'plan-photos'$$, $$values (public.__foto('a', 'suelta'))$$, 'los demás ven la nueva y ya no la anterior');
select public.__as('a');
select is(public.__edita('campus', ''), 'ok', 'y quitar');
select is(public.__guardada('campus'), null, 'queda sin foto');

select isnt_empty($$delete from storage.objects where name = public.__foto('a', 'suelta') returning name$$, 'y borrar el archivo');

-- Bloqueo
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('a'), public.__uid('b'));
select public.__as('b');
select is(public.__ve(), 0, 'con un bloqueo deja de verlas');

select * from finish();
rollback;
