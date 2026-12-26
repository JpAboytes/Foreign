-- Comunidad desde el día uno (20261223000028): campuses, visibilidad de lugares y suggest_people.
--   A = quien consulta. B mismo campus+estado+2 intereses; C solo estado; D solo un interés; E mismo campus y
--   discoverable=false; F amigo; G solicitud pendiente; H bloqueó a A; J bloqueado por A; K sin nada en común; Z admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000028')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated')::text, true)$$;

insert into public.universities (short_name, name) values ('UPX', 'Universidad Prueba'), ('NVA', 'Nueva');
insert into public.campuses (id, university, short_name, campus, city, state, latitude, longitude, is_active) values
  ('c0000000-0000-4000-8000-000000000001', 'Universidad Prueba', 'UPX', 'Norte', 'Mexicali', 'Baja California', 32.6, -115.4, true),
  ('c0000000-0000-4000-8000-000000000002', 'Universidad Prueba', 'UPX', 'Cerrado', 'Mexicali', 'Baja California', 32.6, -115.4, false);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'com-' || l || '@test.invalid', meta::jsonb, now(), now()
from (values
  ('a', '{"name":"Ana","campus_id":"c0000000-0000-4000-8000-000000000001","origin_state":"Sonora","university":"Otra","interests":["zz1","zz2","zz3","zz4"]}'),
  ('b', '{"name":"Beto","campus_id":"c0000000-0000-4000-8000-000000000001","origin_state":"Sonora","interests":["zz2","zz1","otro"]}'),
  ('c', '{"name":"Caro","origin_state":"Sonora"}'),
  ('d', '{"name":"Dani","interests":["zz1"],"university":"Mi escuela"}'),
  ('e', '{"name":"Eli","campus_id":"c0000000-0000-4000-8000-000000000001"}'),
  ('f', '{"name":"Fer","campus_id":"c0000000-0000-4000-8000-000000000001"}'),
  ('1', '{"name":"Gabo","campus_id":"c0000000-0000-4000-8000-000000000001"}'),
  ('2', '{"name":"Hugo","campus_id":"c0000000-0000-4000-8000-000000000001"}'),
  ('3', '{"name":"Juli","campus_id":"c0000000-0000-4000-8000-000000000001"}'),
  ('4', '{"name":"Kike","campus_id":"no-es-uuid","origin_state":"Narnia"}'),
  ('5', '{"name":"Zoe","campus_id":"c0000000-0000-4000-8000-000000000002"}'),
  ('7', '{"name":"Ext1","origin_state":"Extranjero"}'),
  ('8', '{"name":"Ext2","origin_state":"Extranjero"}'),
  ('6', '{"name":"Todos","interests":["zz1","zz2","zz3","zz4"]}')
) as t(l, meta);
insert into public.user_roles (user_id, role) values (public.__uid('5'), 'admin');
update public.profiles set discoverable = false where id = public.__uid('e');
insert into public.friendships (requester_id, addressee_id, status) values
  (public.__uid('f'), public.__uid('a'), 'accepted'),
  (public.__uid('1'), public.__uid('a'), 'pending');
insert into public.blocks (blocker_id, blocked_id) values
  (public.__uid('2'), public.__uid('a')), (public.__uid('a'), public.__uid('3'));

-- Alta y perfil
select is((select campus_id from public.profiles where id = public.__uid('a')),
  'c0000000-0000-4000-8000-000000000001'::uuid, 'el alta guarda el campus');
select is((select origin_state from public.profiles where id = public.__uid('a')), 'Sonora', 'el alta guarda el estado');
select is((select university from public.profiles where id = public.__uid('a')), 'UPX', 'university sale del campus');
select is((select university from public.profiles where id = public.__uid('d')), 'Mi escuela', 'sin campus se conserva el texto');
select ok((select campus_id is null and origin_state is null from public.profiles where id = public.__uid('4')),
  'un campus o estado inválido se descarta sin hacer fallar el alta');
select ok((select campus_id is null from public.profiles where id = public.__uid('5')), 'un campus inactivo se descarta');

set local role authenticated;
select public.__as('a');
select lives_ok($$update public.profiles set university = 'Cambiada' where id = public.__uid('a')$$, 'A edita university');
select is((select university from public.profiles where id = public.__uid('a')), 'UPX', 'con campus, university no se desincroniza');
select throws_ok($$update public.profiles set origin_state = 'Narnia' where id = public.__uid('a')$$, '23514', null,
  'un estado inválido se rechaza');
select lives_ok($$update public.profiles set origin_state = 'Sonora' where id = public.__uid('a')$$, 'un estado válido se acepta');

-- campuses
select is((select count(*) from public.campuses where short_name = 'UPX')::int, 1, 'un usuario no ve campus inactivos');
select throws_ok($$insert into public.campuses (university, short_name, campus, city, state, latitude, longitude)
  values ('X', 'X', 'X', 'X', 'X', 0, 0)$$, '42501', null, 'un usuario no crea campus');
update public.campuses set city = 'Hackeada' where short_name = 'UPX';
delete from public.campuses where short_name = 'UPX';
select is((select city from public.campuses where short_name = 'UPX'), 'Mexicali', 'un usuario no edita ni borra campus');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*) from public.campuses where short_name = 'UPX')::int, 1, 'sin sesión se leen los campus activos');
select throws_ok($$insert into public.campuses (university, short_name, campus, city, state, latitude, longitude)
  values ('X', 'X', 'X', 'X', 'X', 0, 0)$$, '42501', null, 'sin sesión no se crean campus');
select throws_ok($$select * from public.suggest_people()$$, '42501', null, 'sin sesión no hay sugerencias');
reset role;
set local role authenticated;
select public.__as('5');
select is((select count(*) from public.campuses where short_name = 'UPX')::int, 2, 'el admin ve campus inactivos');
select lives_ok($$insert into public.campuses (university, short_name, campus, city, state, latitude, longitude)
  values ('Nueva', 'NVA', 'Centro', 'Tepic', 'Nayarit', 21.5, -104.9)$$, 'el admin crea campus');

-- suggest_people (acotado a los usuarios de la prueba)
select public.__as('a');
select results_eq(
  $$select name, score from public.suggest_people(50) where id in (select public.__uid(l) from unnest(string_to_array('b,c,d,e,f,1,2,3,4,5,6', ',')) l)$$,
  $$values ('Beto', 7), ('Todos', 3), ('Caro', 2), ('Dani', 1)$$,
  'orden y puntos (máximo 3 por intereses); fuera: oculto, amigo, pendiente, bloqueos y sin nada en común');
select ok((select same_campus and same_state and shared_interests = array['zz1', 'zz2']
  from public.suggest_people(50) where id = public.__uid('b')), 'los motivos de Beto son verdaderos');
select ok((select not same_campus and same_state and shared_interests = '{}'
  from public.suggest_people(50) where id = public.__uid('c')), 'los motivos de Caro son verdaderos');
select ok(not exists (select 1 from public.suggest_people(50) where id = public.__uid('a')), 'no me sugiere a mí');
select is((select count(*) from public.suggest_people(1))::int, 1, 'respeta el límite');
select is((select count(*) from public.suggest_people(-5))::int, 1, 'un límite inválido se acota');
select public.__as('4');
select is((select count(*) from public.suggest_people(50))::int, 0, 'sin campus, estado ni intereses no hay sugerencias');
select public.__as('2');
select ok(not exists (select 1 from public.suggest_people(50) where id = public.__uid('a')), 'quien bloqueó tampoco ve al bloqueado');

-- map_locations
select public.__as('a');
insert into public.map_locations (id, created_by, title, latitude, longitude) values
  ('50000000-0000-4000-8000-000000000281', public.__uid('a'), 'Publico', 32.6, -115.4);
insert into public.map_locations (id, created_by, title, latitude, longitude, visibility) values
  ('50000000-0000-4000-8000-000000000282', public.__uid('a'), 'Solo amigos', 32.6, -115.4, 'friends');
insert into public.map_location_ratings (location_id, user_id, stars) values
  ('50000000-0000-4000-8000-000000000281', public.__uid('a'), 5),
  ('50000000-0000-4000-8000-000000000282', public.__uid('a'), 4);
select is((select visibility from public.map_locations where title = 'Publico' and created_by = public.__uid('a')), 'community',
  'por defecto un lugar es de la comunidad');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 2, 'el autor ve los dos');
select throws_ok($$insert into public.map_locations (created_by, title, latitude, longitude, visibility)
  values (public.__uid('a'), 'x', 0, 0, 'secreto')$$, '23514', null, 'visibilidad inválida se rechaza');

select public.__as('b');
select results_eq($$select title from public.map_locations where created_by = public.__uid('a')$$, $$values ('Publico')$$,
  'quien no es amigo solo ve el de la comunidad');
select is((select count(*) from public.map_location_ratings where user_id = public.__uid('a'))::int, 1,
  'ni las calificaciones del lugar solo para amigos');
select throws_ok($$insert into public.map_location_ratings (location_id, user_id, stars)
  values ('50000000-0000-4000-8000-000000000282', public.__uid('b'), 1)$$, '42501', null, 'no califica un lugar que no ve');
select lives_ok($$insert into public.map_location_ratings (location_id, user_id, stars)
  values ('50000000-0000-4000-8000-000000000281', public.__uid('b'), 3)$$, 'sí califica uno de la comunidad');
select public.__as('f');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 2, 'el amigo ve los dos');
select public.__as('1');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 1,
  'una solicitud pendiente no cuenta como amistad');
select public.__as('2');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 0, 'quien bloqueó no ve lugares');
select public.__as('3');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 0, 'el bloqueado tampoco');
select public.__as('5');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 2, 'el admin ve todo para moderar');

-- Falsificar una amistad: el usuario 6 recibe una solicitud de otra cuenta suya y al aceptarla intenta poner a A como solicitante.
reset role;
insert into public.friendships (id, requester_id, addressee_id, status) values
  ('f0000000-0000-4000-8000-000000000001', public.__uid('4'), public.__uid('6'), 'pending');
set local role authenticated;
select public.__as('6');
select throws_ok($$update public.friendships set requester_id = public.__uid('a'), status = 'accepted'
  where id = 'f0000000-0000-4000-8000-000000000001'$$, '42501', null, 'al aceptar no se puede cambiar quién envió la solicitud');
select is((select count(*) from public.map_locations where created_by = public.__uid('a'))::int, 1, 'y no gana acceso a lugares privados');
select lives_ok($$update public.friendships set status = 'accepted' where id = 'f0000000-0000-4000-8000-000000000001'$$,
  'aceptar una solicitud sigue funcionando');
select is((select status from public.friendships where id = 'f0000000-0000-4000-8000-000000000001'), 'accepted', 'la solicitud quedó aceptada');

-- Cambiar la visibilidad y salir de sugerencias desde la propia sesión
update public.map_locations set visibility = 'friends' where id = '50000000-0000-4000-8000-000000000281';
select public.__as('a');
select is((select visibility from public.map_locations where id = '50000000-0000-4000-8000-000000000281'), 'community',
  'un ajeno no cambia la visibilidad');
update public.map_locations set visibility = 'friends' where id = '50000000-0000-4000-8000-000000000281';
select is((select visibility from public.map_locations where id = '50000000-0000-4000-8000-000000000281'), 'friends', 'el autor sí');
select public.__as('b');
update public.profiles set discoverable = false where id = public.__uid('b');
select public.__as('a');
select ok(not exists (select 1 from public.suggest_people(50) where id = public.__uid('b')), 'quien apaga el interruptor sale de sugerencias');
select public.__as('7');
select ok(not exists (select 1 from public.suggest_people(50) where id = public.__uid('8')), '«Extranjero» no cuenta como mismo estado');

-- Siglas de un campus
reset role;
update public.universities set short_name = 'UPZ' where short_name = 'UPX';
select is((select university from public.profiles where id = public.__uid('b')), 'UPZ', 'cambiar las siglas actualiza los perfiles');

select * from finish();
rollback;
