-- Raites programados (20261223000031).
--   a = conductor; b, c, d = pasajeros de su universidad; e = otra universidad; f = sin verificar;
--   1 = verificado sin declarar 18+; 6 = admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(82);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000031')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated')::text, true)$$;
-- Publica con valores válidos y devuelve el status; guarda el id con un nombre.
create temp table viajes (n text primary key, id uuid);
grant all on viajes to public;
create function public.__publica(p_n text, p_dest text default 'Hermosillo', p_seats int default 2) returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.publish_raite('Mexicali', p_dest, now() + interval '2 days', 'America/Tijuana', p_seats, 'Salgo puntual');
  if r ? 'id' then insert into viajes values (p_n, (r ->> 'id')::uuid); end if;
  return r ->> 'status';
end $$;
create function public.__v(p_n text) returns uuid language sql stable as $$select id from viajes where n = p_n$$;
create function public.__pide(p_n text) returns text language sql as $$select public.request_raite_seat(public.__v(p_n)) ->> 'status'$$;
create function public.__responde(p_n text, l text, si boolean) returns text language sql as
  $$select public.respond_raite_seat(public.__v(p_n), public.__uid(l), si) ->> 'status'$$;
-- Lee como postgres, sin RLS.
create function public.__libres(p_n text) returns int language sql security definer as
  $$select seats - seats_taken from public.raites where id = public.__v(p_n)$$;
create function public.__avisos(l text, p_type text, p_n text) returns int language sql security definer as
  $$select count(*)::int from public.notifications where user_id = public.__uid(l) and type = p_type and content_id = public.__v(p_n)::text$$;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'raite-' || l || '@test.invalid', jsonb_build_object('name', 'Persona ' || upper(l)), now(), now()
from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '6']) as l;
insert into public.user_roles (user_id, role) values (public.__uid('6'), 'admin');
insert into public.universities (short_name, name) values ('UPX', 'Universidad Prueba'), ('OTRA', 'Otra Prueba');
insert into public.university_domains (domain, university) values ('upx.test', 'UPX'), ('otra.test', 'OTRA');
insert into public.university_verifications (user_id, university, email)
select public.__uid(l), case when l = 'e' then 'OTRA' else 'UPX' end, l || case when l = 'e' then '@otra.test' else '@upx.test' end from unnest(array['a', 'b', 'c', 'd', 'e', '1']) as l;
insert into public.adult_confirmations (user_id) select public.__uid(l) from unnest(array['a', 'b', 'c', 'd', 'e', 'f']) as l;

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.raites'::regclass, 'public.raite_seats'::regclass)),
  'RLS activo en raites y raite_seats');

-- Publicar
set local role authenticated;
select public.__as('f');
select is(public.__publica('x'), 'not_verified', 'sin verificar no se publica');
select public.__as('1');
select is(public.__publica('x'), 'adult_required', 'sin declarar 18+ no se publica');
select public.__as('a');
select throws_ok($$insert into public.raites (driver_id, origin, destination, departs_at, university, departure_tz)
  values (public.__uid('a'), 'M', 'H', now() + interval '1 day', 'UPX', 'America/Tijuana')$$, '42501', null, 'no se publica escribiendo la tabla');
select is(public.publish_raite('  ', 'H', now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'invalid_text', 'origen vacío');
select is(public.publish_raite('M', repeat('x', 81), now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'invalid_text', 'destino muy largo');
select is(public.publish_raite('M', 'H', now(), 'America/Tijuana', 2) ->> 'status', 'invalid_departure', 'salida pasada');
select is(public.publish_raite('M', 'H', now() + interval '30 days 1 minute', 'America/Tijuana', 2) ->> 'status', 'invalid_departure', 'más de 30 días');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', 0) ->> 'status', 'invalid_seats', '0 lugares');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', 9) ->> 'status', 'invalid_seats', '9 lugares');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', null) ->> 'status', 'invalid_seats', 'sin lugares');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'Marte/Olimpo', 2) ->> 'status', 'invalid_timezone', 'zona horaria inexistente');
select is(public.publish_raite('M', 'H', now() + interval '1 day', 'Factory', 2) ->> 'status', 'invalid_timezone', 'zona que el teléfono no entiende');
select is(public.publish_raite('M', E'\n\t' || chr(8203), now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'invalid_text', 'destino que no se ve');
select is(public.publish_raite(chr(12644) || chr(4447), 'H', now() + interval '1 day', 'America/Tijuana', 2) ->> 'status', 'invalid_text', 'origen con relleno invisible');
select throws_ok($$select public.publish_raite('M', 'H', now() + interval '1 day', 'America/Tijuana', 2, 'eres un pendejo')$$,
  'P0001', null, 'el filtro de contenido también aplica');
select is(public.publish_raite('M', 'H', now() + interval '30 days', 'America/Hermosillo', 8, null) ->> 'status', 'ok', 'límite: 30 días y 8 lugares');
select is(public.__publica('uno', 'Hermosillo', 1), 'ok', 'publica');
select is(public.__publica('dos'), 'ok', 'publica otro');
select is(public.__publica('tres'), 'ok', 'publica otro');
select is(public.__publica('cuatro'), 'ok', 'publica el quinto');
select is(public.__publica('x'), 'too_many_active', 'el sexto activo no');
select throws_ok($$update public.raites set seats = 8$$, '42501', null, 'el conductor no edita la tabla');

-- Quién ve
select public.__as('b');
select is((select count(*)::int from public.raites where driver_id = public.__uid('a')), 5, 'otra cuenta de la misma universidad los ve');
select is((select university || ' ' || departure_tz || ' ' || origin from public.raites where id = public.__v('uno')), 'UPX America/Tijuana Mexicali',
  'la universidad la pone el servidor');
select public.__as('e');
select is((select count(*)::int from public.raites where driver_id = public.__uid('a')), 0, 'otra universidad no los ve');
select is(public.__pide('uno'), 'not_found', 'ni puede pedir lugar');
select public.__as('f');
select is((select count(*)::int from public.raites), 0, 'sin verificar no ve ninguno');
select is(public.__pide('uno'), 'not_verified', 'ni puede pedir lugar');
select public.__as('1');
select is(public.__pide('uno'), 'adult_required', 'sin declarar 18+ no se pide lugar');
select public.__as('6');
select is((select count(*)::int from public.raites where driver_id = public.__uid('a')), 5, 'el admin los ve para revisar reportes');
reset role;
set local role anon;
select throws_ok($$select * from public.raites$$, '42501', null, 'sin sesión no se leen raites');
select throws_ok($$select public.request_raite_seat(gen_random_uuid())$$, '42501', null, 'sin sesión no se pide lugar');
reset role;
set local role authenticated;

-- Pedir y aceptar («uno» tiene un lugar)
select public.__as('a');
select is(public.__pide('uno'), 'own_raite', 'nadie pide lugar en su propio raite');
select public.__as('b');
select is(public.request_raite_seat(gen_random_uuid()) ->> 'status', 'not_found', 'raite inexistente');
select is(public.__pide('uno'), 'ok', 'B pide lugar');
select is(public.__pide('uno'), 'already_requested', 'no dos veces en el mismo');
select is(public.__avisos('a', 'raite_seat_requested', 'uno'), 1, 'el conductor recibe un solo aviso');
select throws_ok($$update public.raite_seats set status = 'accepted'$$, '42501', null, 'el pasajero no se acepta solo');
select throws_ok($$insert into public.raite_seats values (public.__v('dos'), public.__uid('b'), 'accepted')$$, '42501', null, 'ni escribe solicitudes');
select is(public.__responde('uno', 'b', true), 'not_found', 'solo el conductor responde');
select is(public.cancel_raite(public.__v('uno')) ->> 'status', 'not_found', 'solo el conductor cancela el raite');
select public.__as('c');
select is(public.__pide('uno'), 'ok', 'C pide el mismo lugar');
select is((select count(*)::int from public.raite_seats), 1, 'cada pasajero solo ve su solicitud');
select public.__as('a');
select is((select count(*)::int from public.raite_seats where raite_id = public.__v('uno')), 2, 'el conductor ve las dos');
select is(public.__responde('uno', 'b', true), 'ok', 'acepta a B');
select is(public.__responde('uno', 'c', true), 'full', 'C ya no cabe');
select is(public.__responde('uno', 'b', true), 'not_pending', 'no se responde dos veces');
select is(public.__responde('uno', 'c', false), 'ok', 'rechaza a C');
select is(public.__avisos('b', 'raite_seat_accepted', 'uno') + public.__avisos('c', 'raite_seat_rejected', 'uno'), 2, 'los dos reciben su aviso');
select public.__as('d');
select is(public.__pide('uno'), 'full', 'no se pide lugar en uno lleno');
select is((select (seats - seats_taken)::int from public.raites where id = public.__v('uno')), 0, 'los lugares libres se ven sin leer solicitudes');

-- El pasajero cancela
select public.__as('b');
select is(public.cancel_raite_seat(public.__v('uno')) ->> 'status', 'ok', 'B cancela su lugar');
select is(public.__libres('uno'), 1, 'el lugar vuelve a estar libre');
select is(public.__avisos('a', 'raite_seat_cancelled', 'uno'), 1, 'el conductor recibe aviso');
select is(public.cancel_raite_seat(public.__v('uno')) ->> 'status', 'not_active', 'no se cancela dos veces');
select is(public.cancel_raite_seat(public.__v('dos')) ->> 'status', 'not_found', 'no hay lugar que cancelar');

-- El conductor cancela
do $$ begin
  perform public.__as('b'); perform public.__pide('dos');
  perform public.__as('c'); perform public.__pide('dos');
  perform public.__as('a'); perform public.__responde('dos', 'b', true);
end $$;
select is(public.cancel_raite(public.__v('dos')) ->> 'status', 'ok', 'cancela el raite');
select is(public.__avisos('b', 'raite_trip_cancelled', 'dos'), 1, 'el pasajero aceptado recibe aviso');
select is(public.cancel_raite(public.__v('dos')) ->> 'status', 'cancelled', 'no se cancela dos veces');
select is(public.__responde('dos', 'c', true), 'cancelled', 'no se acepta en uno cancelado');
select is(public.__publica('cinco'), 'ok', 'cancelar libera uno de los 5 activos');
select public.__as('b');
select is((select status from public.raites where id = public.__v('dos')), 'cancelled', 'quien pidió lugar lo sigue viendo, cancelado');
select public.__as('d');
select is((select count(*)::int from public.raites where id = public.__v('dos')), 0, 'los demás ya no');
select is(public.__pide('dos'), 'cancelled', 'no se pide lugar en uno cancelado');

-- Ya salió
reset role;
update public.raites set departs_at = now() where id = public.__v('uno');
set local role authenticated;
select public.__as('d');
select is(public.__pide('uno'), 'departed', 'no se pide lugar en uno que ya salió');
select is((select count(*)::int from public.raites where id = public.__v('uno')), 0, 'quien no participó no ve viajes pasados');

-- Bloqueo («tres»: B aceptado, C pendiente)
do $$ begin
  perform public.__as('b'); perform public.__pide('tres');
  perform public.__as('c'); perform public.__pide('tres');
  perform public.__as('a'); perform public.__responde('tres', 'b', true);
  perform public.__as('b'); insert into public.blocks (blocker_id, blocked_id) values (public.__uid('b'), public.__uid('a'));
end $$;
select is((select count(*)::int from public.raites where driver_id = public.__uid('a')), 0, 'quien bloquea deja de ver los raites del otro');
select is((select status from public.raite_seats where raite_id = public.__v('tres')), 'cancelled', 'y su lugar queda cancelado');
select is(public.__libres('tres') || ' ' || public.__avisos('a', 'raite_seat_cancelled', 'tres'), '2 1', 'el lugar se libera y el conductor recibe aviso');
select is(public.__pide('cuatro'), 'not_found', 'con bloqueo no se pide lugar');
select public.__as('a');
select is((select count(*)::int from public.raite_seats where raite_id = public.__v('tres') and passenger_id = public.__uid('b')), 0,
  'el conductor deja de ver a quien lo bloqueó');

-- Borrados («cuatro»: C aceptado; «tres»: C aceptado; «cinco»: D aceptado)
do $$ begin
  perform public.__responde('tres', 'c', true);
  perform public.__as('c'); perform public.__pide('cuatro');
  perform public.__as('d'); perform public.__pide('cinco');
  perform public.__as('a'); perform public.__responde('cuatro', 'c', true); perform public.__responde('cinco', 'd', true);
end $$;
delete from public.raites where id = public.__v('cuatro');
select is((select count(*)::int from public.raites where id = public.__v('cuatro')), 1, 'el conductor no borra, solo cancela');
select public.__as('6');
delete from public.raites where id = public.__v('cuatro');
select is(public.__avisos('c', 'raite_trip_cancelled', 'cuatro'), 1, 'si un admin borra el raite, el pasajero recibe aviso');
reset role;
delete from auth.users where id = public.__uid('d');
select is(public.__libres('cinco') || ' ' || public.__avisos('a', 'raite_seat_cancelled', 'cinco'), '2 1',
  'si un pasajero borra su cuenta, se libera el lugar y el conductor recibe aviso');
delete from auth.users where id = public.__uid('a');
select is((select count(*)::int from public.raites where driver_id = public.__uid('a')), 0, 'los raites se borran con la cuenta');
select is(public.__avisos('b', 'raite_trip_cancelled', 'dos'), 1, 'el aviso de un raite cancelado sobrevive a la cuenta de quien lo canceló');
select ok((select bool_and(content_text not like '%Persona%') from public.notifications where type in ('raite_trip_cancelled', 'raite_seat_cancelled')),
  'los avisos de cancelación no guardan el nombre de quien canceló');
select is(public.__avisos('c', 'raite_trip_cancelled', 'tres'), 1, 'y el pasajero aceptado conserva su aviso');
select ok(exists (select 1 from public.push_queue where user_id = public.__uid('c') and data ->> 'content_id' = public.__v('tres')::text
  and data ->> 'type' = 'raite_trip_cancelled'), 'y también le llega como push');

-- Conductor y pasajero borrados en una sola sentencia
set local role authenticated;
do $$ begin
  perform public.__as('c'); perform public.__publica('seis');
  perform public.__as('b'); perform public.__pide('seis');
  perform public.__as('c'); perform public.__responde('seis', 'b', true);
end $$;
select is(public.__libres('seis'), 1, 'B va con C');
reset role;
select lives_ok($$delete from auth.users where id in (public.__uid('b'), public.__uid('c'))$$, 'se borran los dos a la vez');

select * from finish();
rollback;
