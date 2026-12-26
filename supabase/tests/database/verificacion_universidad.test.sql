-- Verificación del correo de la universidad (20261223000029).
--   A, B, C, D, E, F = usuarios normales; Z (6) = admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(54);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000029')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated')::text, true)$$;
create temp table codigos (l text primary key, code text, send_id bigint);
grant all on codigos to public;
-- Pide un código como lo haría la Edge Function y lo guarda.
create function public.__pide(l text, p_email text) returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.start_university_verification(public.__uid(l), p_email);
  if r ? 'code' then
    insert into codigos values (l, r ->> 'code', (r ->> 'send_id')::bigint)
    on conflict on constraint codigos_pkey do update set code = excluded.code, send_id = excluded.send_id;
  end if;
  return r ->> 'status';
end $$;
create function public.__malo(l text) returns text language sql as
  $$select case when code = '000000' then '000001' else '000000' end from codigos c where c.l = $1$$;

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'ver-' || l || '@test.invalid', now(), now()
from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '6']) as l;
insert into public.user_roles (user_id, role) values (public.__uid('6'), 'admin');
insert into public.universities (short_name, name) values ('UPX', 'Universidad Prueba'), ('OTRA', 'Otra Prueba');
insert into public.university_domains (domain, university) values ('upx.test', 'UPX'), ('otra.test', 'OTRA');

select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.university_domains'::regclass, 'public.university_verifications'::regclass,
  'private.university_codes'::regclass, 'private.university_code_sends'::regclass)), 'RLS activo en las 4 tablas');

-- Pedir código
select is(public.__pide('a', 'no-es-correo'), 'invalid_email', 'correo mal escrito');
select is(public.__pide('a', null), 'invalid_email', 'sin correo');
select is(public.__pide('a', 'ana+1@upx.test'), 'invalid_email', 'los alias con + se rechazan');
select is(public.__pide('a', 'ana..mx@upx.test'), 'invalid_email', 'puntos seguidos');
select is(public.__pide('a', '-ana@upx.test'), 'invalid_email', 'no empieza con guion');
select is(public.__pide('a', repeat('a', 65) || '@upx.test'), 'invalid_email', 'más de 64 caracteres antes de la arroba');
select is(public.__pide('a', 'ana@gmail.com'), 'unknown_domain', 'dominio no registrado');
select is(public.__pide('a', 'ana@falso.upx.test'), 'unknown_domain', 'un subdominio no cuenta');
select is(public.__pide('a', 'ana@upx.test.malo.com'), 'unknown_domain', 'un dominio que solo empieza igual no cuenta');
select is((select count(*)::int from private.university_code_sends where user_id = public.__uid('a')), 0,
  'los rechazos no gastan envíos');
select is(public.__pide('a', '  Ana@UPX.test '), 'ok', 'dominio registrado, sin importar mayúsculas ni espacios');
select ok((select code ~ '^[0-9]{6}$' from codigos where l = 'a'), 'el código tiene 6 dígitos');
select ok((select c.code_hash <> k.code and c.email = 'ana@upx.test' from private.university_codes c, codigos k
  where c.user_id = public.__uid('a') and k.l = 'a'), 'el código se guarda cifrado y el correo normalizado');
select ok((select expires_at = now() + interval '10 minutes' from private.university_codes where user_id = public.__uid('a')),
  'vence en 10 minutos');

-- Confirmar
set local role authenticated;
select public.__as('b');
select is(public.confirm_university_verification((select code from codigos where l = 'a')) ->> 'status', 'expired',
  'el código de A no le sirve a B');
select public.__as('a');
select is(public.confirm_university_verification(public.__malo('a')), '{"status":"wrong_code","attempts_left":4}'::jsonb,
  'código incorrecto: quedan 4 intentos');
select is(public.confirm_university_verification(null) ->> 'status', 'wrong_code', 'un código nulo cuenta como intento');
select is((select count(*)::int from public.university_verifications), 0, 'A sigue sin verificar');
select is(public.confirm_university_verification((select code from codigos where l = 'a')),
  '{"status":"ok","university":"UPX"}'::jsonb, 'con el código correcto queda verificada');
select is((select university || ' ' || email from public.university_verifications), 'UPX ana@upx.test', 'A ve su verificación');
select is(public.confirm_university_verification((select code from codigos where l = 'a')) ->> 'status', 'expired',
  'el código no se puede usar dos veces');

-- Permisos
select throws_ok($$insert into public.university_verifications (user_id, university, email) values (public.__uid('a'), 'UPX', 'x@upx.test')$$,
  '42501', null, 'nadie se verifica escribiendo la tabla');
select throws_ok($$update public.university_verifications set university = 'OTRA'$$, '42501', null, 'nadie cambia su universidad');
select throws_ok($$delete from public.university_verifications$$, '42501', null, 'nadie borra verificaciones');
select throws_ok($$select public.start_university_verification(public.__uid('a'), 'ana@upx.test')$$, '42501', null,
  'la app no puede obtener el código');
select throws_ok($$select public.discard_university_code(1)$$, '42501', null, 'la app no puede anular códigos');
select throws_ok($$select * from private.university_codes$$, '42501', null, 'los códigos no se leen');
select throws_ok($$select * from private.university_code_sends$$, '42501', null, 'los envíos no se leen');
select throws_ok($$insert into public.university_domains values ('malo.test', 'UPX')$$, '42501', null, 'un usuario no agrega dominios');
select ok((select count(*) >= 3 from public.university_domains), 'un usuario lee los dominios');
select public.__as('b');
select is((select count(*)::int from public.university_verifications), 0, 'B no ve la verificación de A');
select public.__as('6');
select is((select count(*)::int from public.university_verifications), 0, 'el admin tampoco lee correos ajenos');
select lives_ok($$insert into public.university_domains values ('nueva.test', 'UPX')$$, 'un admin agrega dominios');
reset role;
set local role anon;
select throws_ok($$select * from public.university_verifications$$, '42501', null, 'sin sesión no se leen verificaciones');
select throws_ok($$select * from public.university_domains$$, '42501', null, 'sin sesión no se leen dominios');
select throws_ok($$select public.confirm_university_verification('000000')$$, '42501', null, 'sin sesión no se confirma');
reset role;

-- Correo ya usado por otra cuenta
select is(public.__pide('b', 'ANA@upx.test'), 'ok', 'pedir código no revela que el correo ya tiene cuenta');
select public.__as('b');
select is(public.confirm_university_verification((select code from codigos where l = 'b')) ->> 'status', 'email_taken',
  'un correo no verifica dos cuentas');
select is((select user_id from public.university_verifications where email = 'ana@upx.test'), public.__uid('a'),
  'la verificación sigue siendo de A');

-- Intentos y vencimiento
select is(public.__pide('c', 'caro@upx.test'), 'ok', 'C pide código');
select public.__as('c');
do $$ begin for i in 1..4 loop perform public.confirm_university_verification(public.__malo('c')); end loop; end $$;
select is(public.confirm_university_verification(public.__malo('c')) ->> 'status', 'no_attempts', 'al quinto fallo se acaban los intentos');
select is(public.confirm_university_verification((select code from codigos where l = 'c')) ->> 'status', 'no_attempts',
  'después de 5 fallos ni el código correcto sirve');
do $$ begin perform public.__pide('d', 'dani@upx.test'); end $$;
update private.university_codes set expires_at = now() - interval '1 second' where user_id = public.__uid('d');
select public.__as('d');
select is(public.confirm_university_verification((select code from codigos where l = 'd')) ->> 'status', 'expired', 'un código vencido no sirve');

-- Límites de envío
do $$ begin perform public.__pide('e', 'e1@upx.test'); perform public.__pide('e', 'e2@upx.test'); end $$;
do $$ begin perform public.discard_university_code((select send_id - 1 from codigos where l = 'e')); end $$;
select is((select count(*)::int from private.university_codes where user_id = public.__uid('e')), 1,
  'la falla tardía de un envío anterior no anula el código nuevo');
do $$ begin perform public.discard_university_code((select send_id from codigos where l = 'e')); end $$;
select public.__as('e');
select is(public.confirm_university_verification((select code from codigos where l = 'e')) ->> 'status', 'expired',
  'si el correo no salió, su código no sirve');
select is(public.__pide('e', 'e3@upx.test'), 'ok', 'tercer envío');
do $$ begin perform public.discard_university_code((select send_id from codigos where l = 'e')); end $$;
select is(public.__pide('e', 'e4@upx.test'), 'rate_limited', 'máximo 3 envíos por hora por cuenta, aunque fallen');
do $$ begin perform public.__pide('a', 'buzon@upx.test'); perform public.__pide('b', 'buzon@upx.test'); perform public.__pide('c', 'buzon@upx.test'); end $$;
select is(public.__pide('d', 'buzon@upx.test'), 'rate_limited', 'máximo 3 envíos por hora al mismo buzón');

-- Dominio retirado y limpieza
do $$ begin perform public.__pide('f', 'fer@nueva.test'); end $$;
delete from public.university_domains where domain = 'nueva.test';
select public.__as('f');
select is(public.confirm_university_verification((select code from codigos where l = 'f')) ->> 'status', 'expired',
  'retirar un dominio anula sus códigos pendientes');
update private.university_codes set expires_at = now();
update private.university_code_sends set sent_at = now() - interval '1 hour' where user_id = public.__uid('e');
do $$ begin perform private.purge_university_codes(); end $$;
select is((select count(*)::int from private.university_codes), 0, 'la limpieza borra los códigos vencidos');
select is((select count(*)::int from private.university_code_sends where user_id = public.__uid('e')), 0, 'y los envíos de hace una hora');

-- Cambio de escuela y borrado de cuenta
do $$ begin perform public.__pide('a', 'ana@otra.test'); end $$;
select public.__as('a');
select public.confirm_university_verification((select code from codigos where l = 'a'));
select is((select university from public.university_verifications where user_id = public.__uid('a')), 'OTRA', 'una verificación nueva sustituye a la anterior');
delete from auth.users where id = public.__uid('a');
select is((select count(*)::int from public.university_verifications where email = 'ana@otra.test'), 0, 'se borra con la cuenta');

select * from finish();
rollback;
