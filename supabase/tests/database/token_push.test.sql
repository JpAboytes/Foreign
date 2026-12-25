-- Un teléfono, una cuenta (20261224000036_token_push_un_solo_dueno.sql): A y B entran, uno después del otro, en el mismo.
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'token-' || left(id, 1) || '@test.invalid',
       jsonb_build_object('name', name, 'terms_version', '2026-10'), now(), now()
  from (values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana'), ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Beto')) as u(id, name);

create function public.__como(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
-- El mismo upsert que hace la app en registerForPushNotifications.
create function public.__registrar(p_token text, p_uid text) returns void language sql as $$
  insert into public.push_tokens (token, user_id, platform, updated_at) values (p_token, p_uid::uuid, 'android', now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = excluded.updated_at;
$$;
create function public.__dueno(p_token text) returns text language sql security definer set search_path = '' as $$
  select string_agg(user_id::text, ',') from public.push_tokens where token = p_token;
$$;

set local role authenticated;
select public.__como('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select lives_ok($$select public.__registrar('ExponentPushToken[tel]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'A registra su teléfono');
select lives_ok($$select public.__registrar('ExponentPushToken[tel]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'A lo registra otra vez al volver a abrir la app');
select lives_ok($$select public.__registrar('ExponentPushToken[otro]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, 'A registra un segundo teléfono');

select public.__como('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select lives_ok($$select public.__registrar('ExponentPushToken[tel]', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'B entra en el primer teléfono sin que A haya cerrado sesión');
select is(public.__dueno('ExponentPushToken[tel]'), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'el teléfono queda solo a nombre de B');
select is(public.__dueno('ExponentPushToken[otro]'), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'el otro teléfono de A no cambia');

select throws_ok($$select public.__registrar('ExponentPushToken[otro]', 'cccccccc-cccc-cccc-cccc-cccccccccccc')$$, '42501', null,
  'B no puede registrar un teléfono a nombre de alguien más');
select is(public.__dueno('ExponentPushToken[otro]'), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'y el intento no le quita el teléfono a A');

reset role;
select * from finish();
rollback;
