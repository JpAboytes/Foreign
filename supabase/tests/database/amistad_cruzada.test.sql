-- Una sola solicitud por pareja (20261224000039_una_solicitud_por_pareja.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cruz-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto'),
               ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Dani')) as u(id, name);

create function public.__como(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select lives_ok($$insert into public.friendships (requester_id, addressee_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'A le manda solicitud a B');
select throws_ok($$insert into public.friendships (requester_id, addressee_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, '23505', null, 'A no la repite');

select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select throws_ok($$insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, '23505', null, 'B no crea otra en sentido contrario');
select lives_ok($$insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$, 'B sí puede agregar a otra persona');

reset role;
select is((select count(*) from public.notifications where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and type = 'friend_request')::int, 0, 'A no recibe aviso de la solicitud que no se creó');

set local role authenticated;
select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
update public.friendships set status = 'accepted' where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select results_eq($$select status from public.friendships where 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' in (requester_id, addressee_id)$$, array['accepted'], 'al aceptar queda una sola fila, aceptada');
select throws_ok($$insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, '23505', null, 'entre amigos no se crea otra solicitud');
select lives_ok($$delete from public.friendships where requester_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$, 'B deja de ser su amigo');
select lives_ok($$insert into public.friendships (requester_id, addressee_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'después se puede volver a agregar');

select * from finish();
rollback;
