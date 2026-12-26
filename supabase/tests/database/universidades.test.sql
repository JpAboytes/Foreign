-- Alta y verificación de universidades (20261225000044).
--   a, b, c, d = estudiantes; e = pide sin correo; f = ajeno; 1 = su cuenta ya usa el correo de la uni;
--   2 = igual, pero confirmada sin que saliera un correo; 3 = entra con Google; 6 = admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(130);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000044')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated')::text, true)$$;
-- Leen y escriben como postgres, sin RLS.
create temp table codigos (l text primary key, code text);
create function public.__pide(l text, p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.start_university_verification(public.__uid(l), p_email);
  if r ? 'code' then
    insert into pg_temp.codigos values (l, r ->> 'code') on conflict on constraint codigos_pkey do update set code = excluded.code;
  end if;
  return r ->> 'status';
end $$;
create function public.__codigo(p_l text) returns text language sql security definer as $$select code from pg_temp.codigos where l = p_l$$;
create function public.__confirma(l text) returns text language plpgsql as $$
begin
  perform public.__as(l);
  return public.confirm_university_verification(public.__codigo(l)) ->> 'status';
end $$;
create function public.__solicita(l text, p_name text, p_campus text, p_email text) returns text language plpgsql as $$
begin
  perform public.__as(l);
  return public.submit_university_request(p_name, p_campus, 'Colima', 'Colima', p_email) ->> 'status';
end $$;
-- La solicitud más nueva: primero la abierta.
create function public.__sol(l text) returns uuid language sql security definer as
  $$select id from public.university_requests where user_id = public.__uid(l) order by resolved_at desc nulls first limit 1$$;
create function public.__estado(l text) returns text language sql security definer as
  $$select status from public.university_requests where id = public.__sol(l)$$;
create function public.__avisos(l text, p_type text) returns int language sql security definer as
  $$select count(*)::int from public.notifications where user_id = public.__uid(l) and type = p_type$$;
create function public.__insignia(p_ve text, l text) returns text language plpgsql as $$
begin perform public.__as(p_ve); return public.get_university_badge(public.__uid(l)); end $$;
create function public.__verif(l text) returns text language plpgsql as $$
begin perform public.__as(l); return public.my_university_verification() ->> 'status'; end $$;
create function public.__campus(l text) returns text language sql security definer as
  $$select c.short_name || ' ' || c.campus || ' ' || p.university from public.profiles p join public.campuses c on c.id = p.campus_id where p.id = public.__uid(l)$$;
create function public.__activa(l text, p_short text, p_name text, p_campuses jsonb) returns text language plpgsql as $$
begin perform public.__as('6'); return public.approve_university_request(public.__sol(l), p_short, p_name, p_campuses) ->> 'status'; end $$;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, confirmation_sent_at, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       case when l in ('1', '2', '3') then 'cuenta' || l || '@upc.test' else 'uni-' || l || '@test.invalid' end,
       jsonb_build_object('name', 'Persona ' || upper(l), 'university', 'Uni escrita'),
       now(), case when l = '1' then now() - interval '1 minute' end, now(), now()
from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '2', '3', '6']) as l;
insert into auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at) values
  (public.__uid('2'), 'dos', 'email', '{"email":"cuenta2@upc.test","email_verified":true}', now(), now(), now()),
  (public.__uid('3'), 'tres', 'google', '{"email":"cuenta3@upc.test","email_verified":true}', now(), now(), now());
insert into public.user_roles (user_id, role) values (public.__uid('6'), 'admin');
insert into public.adult_confirmations (user_id) select public.__uid(l) from unnest(array['a', 'b', 'c', 'd']) as l;

-- Lo que ya existía
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.universities'::regclass,
  'public.university_requests'::regclass, 'private.personal_email_domains'::regclass)), 'RLS activo en las 3 tablas');
select is((select count(*)::int from public.universities where short_name in ('CETYS', 'UABC', 'UNAM', 'IPN', 'ITESM')), 5,
  'las universidades de los campus existentes quedan registradas');
select is((select name from public.universities where short_name = 'CETYS'), 'CETYS Universidad', 'con su nombre completo');
select is((select count(*)::int from public.university_domains where domain = 'cetys.edu.mx' and university = 'CETYS'), 1, 'CETYS conserva su dominio');

set local role authenticated;
-- Solicitar: validaciones
select is(public.__solicita('a', ' ', 'Colima', 'ana@upc.test'), 'invalid_text', 'sin nombre');
select is(public.__solicita('a', 'UP', chr(8203), 'ana@upc.test'), 'invalid_text', 'campus que no se ve');
select is(public.submit_university_request('UP', 'Colima', 'Colima', 'Extranjero') ->> 'status', 'invalid_state', 'solo estados de México');
select is(public.submit_university_request('UP', 'Colima', 'Colima', null) ->> 'status', 'invalid_state', 'sin estado');
select is(public.__solicita('a', 'UP', 'Colima', 'ana'), 'invalid_email', 'correo mal escrito');
select is(public.__solicita('a', 'UP', 'Colima', 'ana@Gmail.com'), 'personal_email', 'Gmail no sirve');
select is(public.__solicita('a', 'UP', 'Colima', 'ana@outlook.com'), 'personal_email', 'Outlook tampoco');
select throws_ok($$select public.__solicita('a', 'Universidad pendejo', 'Colima', null)$$, 'P0001', null, 'el nombre pasa por el filtro de contenido');
select is(public.__solicita('a', 'cetys universidad', 'TIJUANA', null), 'campus_exists', 'un campus que ya está no se pide');
select is(public.submit_university_request('CETYS', 'Tijuana', 'Tijuana', 'Baja California') ->> 'university', 'CETYS', 'y dice de qué universidad es');
reset role;
select is((select count(*)::int from public.university_requests), 0, 'ningún rechazo guarda solicitud');
select is(public.__pide('a', 'ana@upc.test'), 'unknown_domain', 'sin solicitud no se manda código a un dominio nuevo (app instalada)');
select is(public.__pide('a', 'ana@gmail.com'), 'unknown_domain', 'ni a uno personal');
set local role authenticated;

-- Con correo: código y revisión
select is(public.__solicita('a', 'Universidad X', 'Colima', 'otra@upc.test'), 'code_required', 'dominio nuevo: pide código');
select is(public.__solicita('a', '  Universidad   Prueba Colima ', 'Colima', ' Ana@UPC.test '), 'code_required', 'antes de confirmar se puede corregir');
select is((select string_agg(name || '|' || email || '|' || status, ',') from public.university_requests),
  'Universidad Prueba Colima|ana@upc.test|awaiting_code', 'queda una sola, con el texto limpio');
select is(public.__avisos('6', 'university_request'), 0, 'sin confirmar no se avisa al admin');
select public.__as('6');
select is((select count(*)::int from public.university_requests), 0, 'ni la ve');
select is(public.approve_university_request(public.__sol('a'), 'UPC', 'Universidad Prueba Colima', '[]') ->> 'status', 'already_resolved', 'ni la puede activar');
select is(public.__pide('a', 'otra@upc.test'), 'unknown_domain', 'solo se manda al correo de la solicitud');
select is(public.__pide('b', 'ana@upc.test'), 'unknown_domain', 'y solo a la cuenta que la hizo');
select is(public.__pide('a', 'ana@upc.test'), 'ok', 'el código sale');
select is(public.__confirma('a'), 'in_review', 'con el código queda en revisión');
select is((select status || ' ' || (email_confirmed_at is not null) from public.university_requests), 'in_review true', 'y su dueña lo ve');
select is(public.__avisos('6', 'university_request'), 1, 'al admin le llega un aviso');
select is(public.__solicita('a', 'Otra', 'Otro', null), 'already_open', 'una abierta por cuenta');

-- En revisión no da nada
select is(public.__verif('a'), 'none', 'en revisión no está verificada');
select is(public.__insignia('f', 'a'), null, 'ni tiene insignia');
select public.__as('a');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'not_verified', 'ni publica raites');
select is(public.request_raite_seat(gen_random_uuid()) ->> 'status', 'not_verified', 'ni pide lugar');

-- Permisos
select throws_ok($$insert into public.university_requests (user_id, name, campus, city, state, status) values (public.__uid('a'), 'x', 'x', 'x', 'Colima', 'approved')$$,
  '42501', null, 'nadie escribe solicitudes');
select throws_ok($$update public.university_requests set status = 'approved'$$, '42501', null, 'ni se aprueba sola');
select throws_ok($$select public.approve_university_request(public.__sol('a'), 'UPC', 'U', '[]')$$, '42501', null, 'un usuario no activa');
select throws_ok($$select public.reject_university_request(public.__sol('a'), 'no')$$, '42501', null, 'ni rechaza');
select throws_ok($$select * from public.admin_list_university_domains()$$, '42501', null, 'ni ve el conteo por dominio');
select throws_ok($$insert into public.universities (short_name, name) values ('FALSA', 'Falsa')$$, '42501', null, 'ni crea universidades');
select throws_ok($$insert into public.university_domains (domain, university) values ('upc.test', 'CETYS')$$, '42501', null, 'ni agrega dominios');
select throws_ok($$select * from private.personal_email_domains$$, '42501', null, 'ni lee la lista de dominios personales');
select throws_ok($$select private.current_university(public.__uid('a'))$$, '42501', null, 'ni llama funciones internas');
select public.__as('f');
select is((select count(*)::int from public.university_requests), 0, 'nadie ve solicitudes ajenas');
reset role;
set local role anon;
select ok((select count(*) >= 5 from public.universities), 'sin sesión se lee la lista de universidades');
select throws_ok($$select * from public.university_requests$$, '42501', null, 'sin sesión no se leen solicitudes');
select throws_ok($$select public.submit_university_request('U', 'C', 'C', 'Colima')$$, '42501', null, 'ni se solicita');
select throws_ok($$select public.get_university_badge(gen_random_uuid())$$, '42501', null, 'ni se ven insignias');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', public.__uid('f'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
select throws_ok($$select public.submit_university_request('U', 'C', 'C', 'Colima')$$, '42501', null, 'una cuenta anónima no solicita');

-- El grupo del dominio: B confirma, C no llega a confirmar, 1 y 3 no necesitan código, 2 sí, E va sin correo
select is(public.__solicita('b', 'U.P.C.', 'Manzanillo', 'beto@upc.test'), 'code_required', 'B pide la misma');
select is(public.__pide('b', 'beto@upc.test') || ' ' || public.__confirma('b'), 'ok in_review', 'y confirma');
select is(public.__solicita('c', 'UPC', 'Colima', 'ana@upc.test'), 'code_required', 'no se revela que ese correo ya está en otra solicitud');
select is(public.__pide('c', 'ana@upc.test') || ' ' || public.__confirma('c'), 'ok email_taken', 'un correo no sirve para dos solicitudes');
select is(public.__solicita('c', 'UPC', 'Colima', 'caro@upc.test'), 'code_required', 'C corrige y no confirma');
select is(public.__solicita('1', 'UPC', 'Colima', 'cuenta1@upc.test'), 'in_review', 'correo ya confirmado en la cuenta: sin código');
select is(public.__solicita('2', 'UPC', 'Colima', 'cuenta2@upc.test'), 'code_required', 'una cuenta confirmada sin que saliera un correo sí necesita código');
select is(public.__solicita('3', 'UPC', 'Colima', 'cuenta3@upc.test'), 'in_review', 'con Google tampoco hace falta código');
select is(public.__solicita('e', 'UPC', 'Colima', null), 'in_review', 'E pide sin correo');
select public.__as('6');
select is((select count(*)::int from public.university_requests where email_domain = 'upc.test'), 4, 'el admin ve las confirmadas del dominio');

-- Activar: lo que se revisa antes
select is(public.__activa('a', 'cétys', 'Universidad Prueba Colima', '[]'), 'short_name_taken', 'siglas repetidas con otra mayúscula y acento');
select is(public.approve_university_request(public.__sol('a'), 'cétys', 'X', '[]') ->> 'name', 'CETYS Universidad', 'dice quién las tiene');
select is(public.__activa('a', 'UPC', 'Universidad Nacional Autonoma de Mexico', '[]'), 'name_taken', 'nombre repetido');
select is(public.__activa('a', ' ', 'U', '[]'), 'invalid_text', 'sin siglas');
select is(public.__activa('a', 'UPC', null, '[]'), 'university_not_found', 'unir a una que no existe');
select is(public.__activa('a', 'UPC', 'Universidad Prueba Colima', '[]'), 'campus_required', 'sin campus');
select is(public.__activa('a', 'UPC', 'Universidad Prueba Colima', '[{"campus":"Colima","city":"Colima","state":"Colima"}]'), 'invalid_campus', 'campus sin coordenadas');
select is(public.__activa('a', 'UPC', 'Universidad Prueba Colima', '[{"campus":"Colima","city":"Colima","state":"Colima","latitude":91,"longitude":0}]'), 'invalid_campus', 'coordenadas imposibles');
select is((select count(*)::int from public.universities where short_name = 'UPC') || public.__estado('a'), '0in_review', 'ningún rechazo deja algo a medias');

-- Activar
select is(public.approve_university_request(public.__sol('a'), 'UPC', 'Universidad Prueba Colima', jsonb_build_array(
    '{"campus":"Colima","city":"Colima","state":"Colima","latitude":19.24,"longitude":-103.72}'::jsonb,
    jsonb_build_object('campus', 'El Naranjo', 'city', 'Manzanillo', 'state', 'Colima', 'latitude', 19.05, 'longitude', -104.31,
      'request_ids', jsonb_build_array(public.__sol('b')))))
  - 'university', '{"status":"ok","resolved":6}'::jsonb, 'activa y cierra todas las del dominio');
select is((select count(*)::int from public.campuses where short_name = 'UPC' and university = 'Universidad Prueba Colima'), 2, 'crea sus campus con el nombre completo');
select is((select university from public.university_domains where domain = 'upc.test'), 'UPC', 'aprueba el dominio');
select is(public.__verif('a') || ' ' || public.__verif('b') || ' ' || public.__verif('1') || ' ' || public.__verif('3'),
  'verified verified verified verified', 'verifica a todos los que confirmaron');
select is(public.__verif('c') || ' ' || public.__verif('2'), 'none none', 'pero no a quien no confirmó su correo');
select is((select string_agg(coalesce(email, 'null'), ',') from public.university_requests), 'null', 'y ese correo no se conserva');
select is(public.__campus('a') || ', ' || public.__campus('b') || ', ' || public.__campus('c'), 'UPC Colima UPC, UPC El Naranjo UPC, UPC Colima UPC',
  'asigna el campus que pidió cada quien');
select is(public.__avisos('a', 'university_approved') + public.__avisos('c', 'university_approved'), 2, 'todos reciben su aviso');
select is(public.__activa('a', 'UPC', null, '[]'), 'already_resolved', 'no se resuelve dos veces');
reset role;
set local role anon;
select is((select count(*)::int from public.campuses where short_name = 'UPC'), 2, 'aparece en el selector sin publicar otra versión');
reset role;
select ok(exists (select 1 from public.push_queue where user_id = public.__uid('a') and title = 'Tu universidad ya está en Foreign'
  and body = 'UPC ya está en Foreign y tu correo quedó verificado'), 'el push dice que quedó verificada');
set local role authenticated;

-- Sin correo institucional
select is(public.__activa('e', 'upc', null, '[]'), 'ok', 'unir la solicitud sin correo a la universidad ya activa');
select is(public.__verif('e') || ' ' || public.__estado('e'), 'none approved', 'aprobada, pero no verificada');
select is(public.__campus('e'), 'UPC Colima UPC', 'y recibe su campus');

-- Insignia
select is(public.__insignia('f', 'a'), 'UPC', 'los demás ven la universidad verificada');
select is((select count(*)::int from public.university_verifications), 0, 'nunca el correo');
select is(public.__insignia('f', 'e'), null, 'sin verificar no hay insignia');
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('f'), public.__uid('a'));
select is(coalesce(public.__insignia('f', 'a'), public.__insignia('a', 'f'), 'nada'), 'nada', 'con un bloqueo no se ve');
select public.__as('a');
select is(public.get_university_badge(public.__uid('b')), 'UPC', 'entre compañeros sí');

-- Dominio ya aprobado: verificación directa, subdominio y segundo dominio
select is(public.__pide('c', 'caro@upc.test') || ' ' || public.__confirma('c'), 'ok ok', 'con el dominio aprobado, C se verifica sin otra solicitud');
select public.__as('2');
select is(public.verify_with_account_email() ->> 'status', 'not_available', 'sin prueba del correo hace falta código');
select public.__as('1');
select is(public.verify_with_account_email() ->> 'status', 'not_available', 'si no alarga la que ya tiene, no dice que renovó');
reset role;
delete from public.university_verifications where user_id = public.__uid('1');
set local role authenticated;
select is(public.verify_with_account_email(), '{"status":"ok","university":"UPC"}'::jsonb, 'con prueba, no');
reset role;
delete from public.university_verifications where user_id = public.__uid('1');
set local role authenticated;
select is(public.__solicita('1', 'UPC', 'Tecomán', 'cuenta1@upc.test') || ' ' || public.__verif('1'), 'in_review verified',
  'pedir otro campus con un dominio ya aprobado la deja verificada de una vez');
select is(public.__pide('d', 'dani@alumno.upc.test'), 'unknown_domain', 'un subdominio sin aprobar no verifica');
select is(public.__solicita('d', 'UPC', 'Colima', 'dani@alumno.upc.test'), 'code_required', 'pero se puede pedir aunque el campus ya exista');
select is(public.__pide('d', 'dani@alumno.upc.test') || ' ' || public.__confirma('d') || ' ' || public.__activa('d', 'UPC', null, '[]'),
  'ok in_review ok', 'y unirlo a la misma universidad');
select public.__as('a');
select is(public.publish_raite('Colima', 'Guadalajara', now() + interval '2 days', 'America/Mexico_City', 2) ->> 'status', 'ok', 'A publica un raite');
select public.__as('d');
select is((select string_agg(university, ',') from public.raites), 'UPC', 'D, del otro dominio, lo ve');
select is(public.request_raite_seat((select id from public.raites)) ->> 'status', 'ok', 'y pide lugar');
select public.__as('a');
select is(public.respond_raite_seat((select id from public.raites), public.__uid('d'), true) ->> 'status', 'ok', 'A lo acepta');
select public.__as('6');
select results_eq($$select domain, verified_count from public.admin_list_university_domains() where university = 'UPC'$$,
  $$values ('alumno.upc.test'::text, 1), ('upc.test'::text, 5)$$, 'el panel cuenta a quienes dependen de cada dominio');

-- Renombrar cambia las siglas en todos lados
update public.universities set short_name = 'UP Colima', name = 'Universidad Prueba de Colima' where short_name = 'UPC';
select throws_ok($$update public.universities set short_name = 'c.é.t.y.s' where short_name = 'UP Colima'$$, '23505', null, 'tampoco renombrando se repiten siglas');
select throws_ok($$insert into public.university_domains (domain, university) values ('gmail.com', 'CETYS')$$, '23514', null, 'ni el admin aprueba un dominio personal');
reset role;
select is((select string_agg(distinct x, ',') from (select short_name || '/' || university as x from public.campuses where short_name like 'UP%'
    union all select university || '/Universidad Prueba de Colima' from public.university_domains where domain like '%upc.test'
    union all select university || '/Universidad Prueba de Colima' from public.university_verifications where email like '%upc.test'
    union all select university || '/Universidad Prueba de Colima' from public.raites
    union all select university || '/Universidad Prueba de Colima' from public.profiles where campus_id is not null) t),
  'UP Colima/Universidad Prueba de Colima', 'renombrar cambia campus, dominios, verificaciones, raites y perfiles');

-- Vencimiento
update public.university_verifications set verified_at = now() - interval '12 months' + interval '29 days 12 hours' where user_id = public.__uid('d');
do $$ begin perform private.university_daily_job(); perform private.university_daily_job(); end $$;
select is(public.__avisos('d', 'university_expiring') || public.__verif('d'), '1expiring', 'un solo aviso 30 días antes');
update public.university_verifications set verified_at = now() - interval '12 months' + interval '6 days 12 hours' where user_id = public.__uid('d');
do $$ begin perform private.university_daily_job(); perform private.university_daily_job(); end $$;
select is((select string_agg(substring(content_text from 'vence en \d+ días'), ',' order by content_text) from public.notifications
  where user_id = public.__uid('d') and type = 'university_expiring'), 'vence en 30 días,vence en 7 días', 'y otro 7 días antes');
update public.university_verifications set verified_at = now() - interval '12 months' where user_id in (public.__uid('d'), public.__uid('b'));
set local role authenticated;
select is(public.__verif('d') || ' ' || coalesce(public.__insignia('a', 'd'), 'sin insignia'), 'expired sin insignia', 'a los 12 meses vence y se va la insignia');
select public.__as('d');
select is((select count(*)::int from public.raites), 1, 'conserva el lugar aceptado');
select is((select count(*)::int from public.university_verifications), 0, 'la app instalada la ve como sin verificar y pide el correo');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'not_verified', 'no publica otros');
select public.__as('b');
select is((select count(*)::int from public.raites), 0, 'ni ve los de los demás');
reset role;
delete from private.university_code_sends;
set local role authenticated;
select is(public.__pide('b', 'beto@upc.test') || ' ' || public.__confirma('b') || ' ' || public.__verif('b'), 'ok ok verified', 'al renovar regresa');
select is((select count(*)::int from public.raites), 1, 'y vuelve a ver raites');

-- Retirar un dominio
select public.__as('6');
delete from public.university_domains where domain = 'upc.test';
select is(public.__verif('b') || ' ' || coalesce(public.__insignia('6', 'b'), 'sin insignia'), 'domain_removed sin insignia', 'retirar el dominio quita la insignia');
select public.__as('b');
select is((select count(*)::int from public.raites), 0, 'y los raites');

-- Una verificación más nueva con otro correo no se cambia al solicitar
reset role;
delete from public.university_requests where user_id = public.__uid('1');
update public.university_verifications set university = 'CETYS', email = 'uno@cetys.edu.mx', verified_at = now() where user_id = public.__uid('1');
insert into public.university_domains (domain, university) values ('upc.test', 'UP Colima');
set local role authenticated;
select is(public.__solicita('1', 'UP Colima', 'Colima', 'cuenta1@upc.test') || ' ' || public.__insignia('6', '1'), 'campus_exists CETYS',
  'solicitar no cambia una verificación más nueva');
select public.__as('6');
delete from public.university_domains where domain = 'upc.test';

-- Volver a aprobar el dominio con otra universidad
select is(public.__solicita('b', 'Uni Corregida', 'Centro', 'beto@upc.test'), 'in_review', 'B vuelve a pedirla con el correo que ya probó');
reset role;
update public.university_verifications set expiry_reminders = 1 where user_id = public.__uid('b');
set local role authenticated;
select is(public.__activa('b', 'UCO', 'Uni Corregida', '[{"campus":"Centro","city":"Colima","state":"Colima","latitude":19.24,"longitude":-103.72}]')
  || ' ' || public.__verif('b') || ' ' || public.__insignia('6', 'b'), 'ok verified UCO', 'y queda verificada con la nueva');
reset role;
select is((select expiry_reminders::int from public.university_verifications where user_id = public.__uid('b')), 1, 'sin repetir avisos de vencimiento');
set local role authenticated;

-- Rechazar
select is(public.__solicita('f', 'Uni Falsa', 'Centro', 'fer@falsa.test') || ' ' || public.__pide('f', 'fer@falsa.test') || ' ' || public.__confirma('f'),
  'code_required ok in_review', 'F pide otra');
select public.__as('6');
select is(public.reject_university_request(public.__sol('f'), ' ') ->> 'status', 'invalid_reason', 'rechazar pide un motivo');
select is(public.reject_university_request(public.__sol('f'), 'No encontramos esa escuela'), '{"status":"ok","resolved":1}'::jsonb, 'rechaza');
select public.__as('f');
select is((select status || ': ' || rejection_reason from public.university_requests), 'rejected: No encontramos esa escuela', 'la persona ve el motivo');
select is(public.__avisos('f', 'university_rejected') || public.__solicita('f', 'Otra Uni', 'Centro', null), '1in_review', 'recibe su aviso y puede pedir otra');
reset role;
update public.university_requests set resolved_at = now() - interval '29 days' where user_id = public.__uid('f') and status = 'rejected';
do $$ begin perform private.university_daily_job(); end $$;
select is((select email from public.university_requests where user_id = public.__uid('f') and status = 'rejected'), 'fer@falsa.test', 'a los 29 días su correo sigue');
update public.university_requests set resolved_at = now() - interval '30 days' where user_id = public.__uid('f') and status = 'rejected';
do $$ begin perform private.university_daily_job(); end $$;
select is((select email from public.university_requests where user_id = public.__uid('f') and status = 'rejected'), null, 'a los 30 se borra');

-- Tope diario
delete from private.university_code_sends;
insert into private.university_code_sends (email_hash, new_domain, sent_at) select 'x' || i, true, now() - interval '2 hours' from generate_series(1, 30) i;
insert into public.university_requests (user_id, name, campus, city, state, email, status, created_at)
values (public.__uid('2'), 'Nueva', 'Centro', 'Colima', 'Colima', 'dos@nueva.test', 'awaiting_code', now() - interval '7 days');
do $$ begin perform private.purge_university_codes(); end $$;
select is(public.__pide('2', 'dos@nueva.test'), 'daily_limit', 'el código 31 del día a dominios nuevos no sale');
select is(public.__pide('2', 'dos@cetys.edu.mx'), 'ok', 'los dominios aprobados siguen funcionando');
update private.university_code_sends set sent_at = now() - interval '24 hours' where email_hash = 'x1';
select is(public.__pide('2', 'dos@nueva.test'), 'ok', 'y se libera al pasar 24 horas');
do $$ begin perform private.university_daily_job(); end $$;
select is(public.__estado('2'), 'approved', 'una solicitud sin confirmar se borra a la semana');

delete from auth.users where id = public.__uid('f');
select is((select count(*)::int from public.university_requests where user_id = public.__uid('f')), 0, 'las solicitudes se borran con la cuenta');

select * from finish();
rollback;
