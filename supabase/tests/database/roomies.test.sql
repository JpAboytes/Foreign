-- Roomies y vivienda (20261223000030): 18+, anuncios, límites, hábitos, compatibilidad, fotos y reportes.
--   A publica. B no es su amigo; C bloqueó a A; D bloqueado por A; E cuenta anónima;
--   1, 2 y 3 reportan; 4 y 5 dan los otros pares de compatibilidad; 9 admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(84);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000030')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated',
      'is_anonymous', l = 'e')::text, true)$$;
-- Anuncios de prueba: 1 cuarto, 2 depa, 3 busco.
create function public.__lid(n int) returns uuid language sql immutable as
  $$select ('30000000-0000-4000-8000-00000000000' || n)::uuid$$;
-- ¿Qué anuncios de A ve quien pregunta?
create function public.__sees() returns int language sql as
  $$select count(*)::int from public.housing_listings where owner_id = public.__uid('a')$$;

insert into public.universities (short_name, name) values ('UPR', 'Universidad Prueba');
insert into public.campuses (id, university, short_name, campus, city, state, latitude, longitude) values
  ('c0000000-0000-4000-8000-000000000030', 'Universidad Prueba', 'UPR', 'Norte', 'Mexicali', 'Baja California', 32.6, -115.4);
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, is_anonymous, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       case when l <> 'e' then 'roomie-' || l || '@test.invalid' end, jsonb_build_object('name', 'Persona ' || l), l = 'e', now(), now()
from unnest(string_to_array('a,b,c,d,e,1,2,3,4,5,9', ',')) as l;
insert into public.user_roles (user_id, role) values (public.__uid('9'), 'admin');
insert into public.blocks (blocker_id, blocked_id) values
  (public.__uid('c'), public.__uid('a')), (public.__uid('a'), public.__uid('d'));

-- ---------------------------------------------------------------------------
-- 18+
-- ---------------------------------------------------------------------------
set local role authenticated;
select public.__as('a');
select throws_like($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10')$$,
  '%18 años%', 'sin declarar 18+ la base rechaza la publicación');
select lives_ok($$insert into public.adult_confirmations default values$$, 'A declara 18+');
select ok((select confirmed_at = now() from public.adult_confirmations), 'la fecha la pone la base');
select throws_ok($$insert into public.adult_confirmations (user_id) values (public.__uid('b'))$$, '42501', null,
  'nadie declara por otra persona');
select throws_ok($$update public.adult_confirmations set confirmed_at = now() - interval '1 year'$$, '42501', null,
  'la declaración no se edita');
select public.__as('b');
select is((select count(*) from public.adult_confirmations)::int, 0, 'la declaración de otra persona no se lee');
insert into public.adult_confirmations default values;

-- ---------------------------------------------------------------------------
-- Publicar
-- ---------------------------------------------------------------------------
select public.__as('a');
reset role;
-- Con ids conocidos (la app no los elige).
insert into public.housing_listings (id, owner_id, kind, campus_id, zone, price_mxn, available_from) values
  (public.__lid(1), public.__uid('a'), 'room', 'c0000000-0000-4000-8000-000000000030', 'Nueva', 3500, '2027-01-10');
set local role authenticated;
select lives_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, min_stay_months,
    services, furnished, living_preference, description, photo_paths, status)
  values ('whole_place', 'c0000000-0000-4000-8000-000000000030', 'Cuauhtémoc', 9000, '2027-01-15', 6,
    array['water', 'internet'], true, 'women', 'Dos recámaras', array[public.__uid('a')::text || '/x.jpg'], 'active')$$,
  'publica un depa completo con todos los campos');
select lives_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('seeking', 'c0000000-0000-4000-8000-000000000030', 'Cerca del campus', 4000, '2027-02-01')$$, 'publica «Busco cuarto»');
select is(public.__sees(), 3, 'A ve sus tres anuncios');
select ok((select bool_and(expires_at = now() + interval '30 days') from public.housing_listings where owner_id = public.__uid('a')),
  'vencen a los 30 días');
select throws_like($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10')$$,
  '%3 publicaciones activas%', 'la cuarta activa se rechaza');
select lives_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, status)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Pausada', 3000, '2027-01-10', 'paused')$$, 'una pausada no cuenta');
select throws_like($$update public.housing_listings set status = 'active' where zone = 'Pausada'$$,
  '%3 publicaciones activas%', 'tampoco se activa por la puerta de atrás');
select throws_like($$select public.renew_housing_listing((select id from public.housing_listings where zone = 'Pausada'))$$,
  '%3 publicaciones activas%', 'ni renovándola');
delete from public.housing_listings where zone = 'Pausada';
select is(public.__sees(), 3, 'el dueño borra su anuncio');

select public.__as('b');
select throws_ok($$insert into public.housing_listings (kind, campus_id, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 3000, '2027-01-10')$$, '23502', null, 'sin zona no se publica');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', '2027-01-10')$$, '23502', null, 'sin precio no se publica');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000)$$, '23502', null, 'sin fecha no se publica');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, services)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', array['yate'])$$, '23514', null,
  'un servicio desconocido se rechaza');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, services)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', array_fill('water'::text, array[5]))$$, '23514', null,
  'los servicios repetidos no inflan el anuncio');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, owner_id)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', public.__uid('a'))$$, '42501', null,
  'no se publica a nombre de otra persona');
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, expires_at)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', '2099-01-01')$$, '42501', null,
  'nadie elige su propio vencimiento');
select throws_like($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, photo_paths)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', array[public.__uid('a')::text || '/x.jpg'])$$,
  '%fotos deben ser tuyas%', 'no se usan fotos de la carpeta de otra persona');
select throws_like($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from, description)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10', 'no seas pendejo')$$,
  '%lenguaje ofensivo%', 'el filtro revisa la descripción');
select throws_like($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'pendejo', 3000, '2027-01-10')$$,
  '%lenguaje ofensivo%', 'y la zona');

-- ---------------------------------------------------------------------------
-- Quién ve qué
-- ---------------------------------------------------------------------------
select is(public.__sees(), 3, 'B, que no es amigo, ve las activas');
select is((select count(*) from public.housing_listings where campus_id = 'c0000000-0000-4000-8000-000000000030'
  and kind = 'room' and price_mxn <= 3500 and available_from <= '2027-01-10')::int, 1, 'se filtra por campus, tipo, precio y fecha');
update public.housing_listings set zone = 'Hackeada' where owner_id = public.__uid('a');
delete from public.housing_listings where owner_id = public.__uid('a');
select is((select count(*) from public.housing_listings where owner_id = public.__uid('a') and zone <> 'Hackeada')::int, 3,
  'B no edita ni borra anuncios ajenos');
select throws_ok($$select public.renew_housing_listing(public.__lid(1))$$, 'P0002', null, 'ni los renueva');
select public.__as('c');
select is(public.__sees(), 0, 'quien bloqueó a A no ve sus anuncios');
select public.__as('d');
select is(public.__sees(), 0, 'el bloqueado por A tampoco');
insert into public.adult_confirmations default values;
insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'De D', 3000, '2027-01-10');
select public.__as('a');
select is((select count(*) from public.housing_listings where owner_id = public.__uid('d'))::int, 0, 'y A no ve los de quien bloqueó');
select public.__as('e');
select is(public.__sees(), 0, 'una cuenta anónima no ve anuncios');
insert into public.adult_confirmations default values;
select throws_ok($$insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  values ('room', 'c0000000-0000-4000-8000-000000000030', 'Centro', 3000, '2027-01-10')$$, '42501', null, 'ni publica');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select * from public.housing_listings$$, '42501', null, 'sin sesión no se leen anuncios');
select throws_ok($$select * from public.roommate_match(array[public.__lid(1)])$$, '42501', null, 'ni compatibilidad');
reset role;

-- Pausar, ocupar, vencer y renovar
set local role authenticated;
select public.__as('a');
update public.housing_listings set status = 'paused' where id = public.__lid(1);
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 0, 'una pausada no le llega a B');
select public.__as('9');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 1, 'al admin sí');
select public.__as('a');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 1, 'y a su dueño');
update public.housing_listings set status = 'taken' where id = public.__lid(1);
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 0, 'una ocupada no le llega a B');
reset role;
update public.housing_listings set status = 'active', expires_at = now() - interval '1 minute' where id = public.__lid(1);
set local role authenticated;
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 0, 'una vencida no le llega a B');
select public.__as('a');
select is(public.renew_housing_listing(public.__lid(1)), now() + interval '30 days', 'renovar da otros 30 días');
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 1, 'y vuelve a verse');

-- ---------------------------------------------------------------------------
-- Hábitos y compatibilidad
-- ---------------------------------------------------------------------------
select is((select count(*) from public.roommate_match(array[public.__lid(1)]))::int, 0, 'si nadie contestó, no hay nivel');
select public.__as('a');
insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets) values (0, 0, 0, 0, 0, 1);
select public.__as('b');
select is((select count(*) from public.roommate_match(array[public.__lid(1)]))::int, 0, 'si solo contestó uno, tampoco');
select is((select count(*) from public.roomie_profiles)::int, 0, 'B no lee las respuestas de A');
select throws_ok($$insert into public.roomie_profiles (user_id, schedule, cleanliness, guests, noise, smoking, pets)
  values (public.__uid('1'), 0, 0, 0, 0, 0, 0)$$, '42501', null, 'nadie contesta por otra persona');
select throws_ok($$insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets)
  values (3, 0, 0, 0, 0, 0)$$, '23514', null, 'una opción inexistente se rechaza');
-- Par 1: todo igual o indiferente, 12 puntos.
insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets) values (0, 0, 0, 0, 1, 2);
select results_eq($$select level, matches, similar_habits, clashes from public.roommate_match(array[public.__lid(1)])$$,
  $$values ('high', array['schedule','cleanliness','guests','noise','smoking','pets'], '{}'::text[], '{}'::text[])$$, 'par 1: 12 puntos, Alta');
select is((select count(*) from public.roommate_match(array(select id from public.housing_listings)))::int, 2,
  'depa completo no lleva compatibilidad; «Tengo cuarto» y «Busco cuarto» sí');
-- Par 2: B fuma: 10 puntos con choque, baja a Media.
update public.roomie_profiles set smoking = 2 where user_id = public.__uid('b');
select results_eq($$select level, clashes from public.roommate_match(array[public.__lid(1)])$$,
  $$values ('medium', array['smoking'])$$, 'par 2: un choque al fumar baja de Alta a Media');
-- Par 3: 4 vecinas (4) + 4 = 8, Media. Con una igual más son 9, Alta.
select public.__as('4');
insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets) values (1, 1, 1, 1, 1, 1);
select results_eq($$select level, similar_habits from public.roommate_match(array[public.__lid(1)])$$,
  $$values ('medium', array['schedule','cleanliness','guests','noise'])$$, 'par 3: 8 puntos, Media');
update public.roomie_profiles set schedule = 0 where user_id = public.__uid('4');
select is((select level from public.roommate_match(array[public.__lid(1)])), 'high', '9 puntos ya es Alta');
-- Par 4: opuestos en todo: 4 puntos por fumar/mascotas menos el choque al fumar = 2, Baja.
select public.__as('5');
insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets) values (2, 2, 2, 2, 2, 2);
select results_eq($$select level, matches from public.roommate_match(array[public.__lid(1)])$$,
  $$values ('low', array['pets'])$$, 'par 4: 2 puntos, Baja');
update public.roomie_profiles set schedule = 1, cleanliness = 0, smoking = 2 where user_id = public.__uid('5');
select is((select level from public.roommate_match(array[public.__lid(1)])), 'low', '5 puntos sigue siendo Baja');
update public.roomie_profiles set guests = 1 where user_id = public.__uid('5');
select is((select level from public.roommate_match(array[public.__lid(1)])), 'medium', '6 puntos ya es Media');
select public.__as('a');
select is((select count(*) from public.roommate_match(array[public.__lid(1)]))::int, 0, 'mi propio anuncio no lleva nivel');
select public.__as('c');
insert into public.roomie_profiles (schedule, cleanliness, guests, noise, smoking, pets) values (0, 0, 0, 0, 0, 0);
select is((select count(*) from public.roommate_match(array[public.__lid(1)]))::int, 0, 'con bloqueo no se filtra la compatibilidad');
select public.__as('9');
select is((select count(*) from public.roomie_profiles)::int, 0, 'ni el admin lee las respuestas');
select public.__as('b');
delete from public.roomie_profiles;
select is((select count(*) from public.roommate_match(array[public.__lid(1)]))::int, 0, 'al borrar mis hábitos deja de haber nivel');

-- ---------------------------------------------------------------------------
-- Fotos
-- ---------------------------------------------------------------------------
reset role;
select is((select public from storage.buckets where id = 'housing-photos'), false, 'el bucket es privado');
set local role authenticated;
select public.__as('a');
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values
  ('housing-photos', public.__uid('a')::text || '/x.jpg', public.__uid('a')::text),
  ('housing-photos', public.__uid('a')::text || '/suelta.jpg', public.__uid('a')::text)$$, 'A sube fotos a su carpeta');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('housing-photos', public.__uid('b')::text || '/x.jpg')$$,
  '42501', null, 'pero no a la de otra persona');
select public.__as('b');
select results_eq($$select name from storage.objects where bucket_id = 'housing-photos'$$,
  $$values (public.__uid('a')::text || '/x.jpg')$$, 'B solo ve la foto que está en un anuncio visible');
select public.__as('d');
select is((select count(*) from storage.objects where bucket_id = 'housing-photos')::int, 0, 'con bloqueo no se ven las fotos');
select public.__as('e');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('housing-photos', public.__uid('e')::text || '/x.jpg')$$,
  '42501', null, 'una cuenta anónima no sube fotos');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*) from storage.objects where bucket_id = 'housing-photos')::int, 0, 'sin sesión no se ven fotos');
reset role;
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Reportes
-- ---------------------------------------------------------------------------
select public.__as('1');
insert into public.reports (reporter_id, target_type, target_id, reason) values
  (public.__uid('1'), 'housing_listing', public.__lid(1), 'Fraude'),
  (public.__uid('1'), 'housing_listing', upper(public.__lid(1)::text), 'Fraude otra vez');
select public.__as('2');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('2'), 'housing_listing', public.__lid(1), 'Fraude');
select public.__as('a');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('a'), 'housing_listing', public.__lid(1), 'Yo');
select public.__as('e');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('e'), 'housing_listing', public.__lid(1), 'Anon');
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 1,
  'dos personas (una repetida), el dueño y una cuenta anónima no la ocultan');
select public.__as('3');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('3'), 'housing_listing', public.__lid(1), 'Fraude');
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 0, 'la tercera persona la oculta');
select throws_ok($$select public.admin_set_listing_hidden(public.__lid(1), false)$$, '42501', null, 'un usuario no la restaura');
select public.__as('a');
select ok((select hidden_at is not null from public.housing_listings where id = public.__lid(1)), 'el dueño la ve marcada como oculta');
select throws_ok($$update public.housing_listings set hidden_at = null where id = public.__lid(1)$$, '42501', null, 'y no puede quitarle la marca');
select public.renew_housing_listing(public.__lid(1));
select ok((select hidden_at is not null from public.housing_listings where id = public.__lid(1)), 'renovar no la restaura');
select public.__as('9');
select is((select count(*) from public.notifications where user_id = public.__uid('9')
  and content_text = 'Nuevo reporte de un anuncio de vivienda pendiente de revisión')::int, 6, 'el admin recibe cada aviso');
select lives_ok($$select public.admin_set_listing_hidden(public.__lid(1), false)$$, 'el admin la restaura');
select is((select count(*) from public.reports where target_type = 'housing_listing' and status = 'open')::int, 0,
  'y sus reportes quedan descartados');
select public.__as('4');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('4'), 'housing_listing', public.__lid(1), 'Fraude');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 1, 'un reporte más no la vuelve a ocultar');
select lives_ok($$insert into public.reports (reporter_id, target_type, target_id, reason)
  select public.__uid('4'), t, 'x', 'prueba' from unnest(array['post','comment','forum_question','forum_answer','message','user','map_location','raite']) t$$,
  'los tipos de reporte anteriores siguen funcionando');
select public.__as('9');
select public.admin_set_listing_hidden(public.__lid(1), true);
select public.__as('b');
select is((select count(*) from public.housing_listings where id = public.__lid(1))::int, 0, 'el admin también la oculta a mano');

-- ---------------------------------------------------------------------------
-- Id creado en el teléfono (reintentos). Persona 5, sin anuncios previos.
-- ---------------------------------------------------------------------------
select public.__as('5');
insert into public.adult_confirmations default values;
select lives_ok($$insert into public.housing_listings (id, kind, campus_id, zone, price_mxn, available_from)
  values (public.__lid(4), 'room', 'c0000000-0000-4000-8000-000000000030', 'Con id', 3000, '2027-01-10')$$,
  'el dueño publica con un id propio');
select throws_ok($$insert into public.housing_listings (id, kind, campus_id, zone, price_mxn, available_from)
  values (public.__lid(4), 'room', 'c0000000-0000-4000-8000-000000000030', 'Con id', 3000, '2027-01-10')$$,
  '23505', null, 'repetir el id no publica dos veces');
select throws_ok($$update public.housing_listings set id = public.__lid(5) where id = public.__lid(4)$$, '42501', null,
  'el id no se cambia');
insert into public.housing_listings (kind, campus_id, zone, price_mxn, available_from)
  select 'room', 'c0000000-0000-4000-8000-000000000030', 'Otra', 3000, '2027-01-10' from generate_series(1, 2);
select throws_like($$insert into public.housing_listings (id, kind, campus_id, zone, price_mxn, available_from)
  values (public.__lid(4), 'room', 'c0000000-0000-4000-8000-000000000030', 'Con id', 3000, '2027-01-10')$$,
  '%3 publicaciones activas%', 'con 3 activas, repetir el id da el tope y no 23505');

-- ---------------------------------------------------------------------------
-- Borrar la cuenta
-- ---------------------------------------------------------------------------
reset role;
delete from auth.users where id = public.__uid('a');
select is((select count(*) from public.housing_listings where owner_id = public.__uid('a'))
  + (select count(*) from public.roomie_profiles where user_id = public.__uid('a'))
  + (select count(*) from public.adult_confirmations where user_id = public.__uid('a')), 0::bigint,
  'borrar la cuenta borra anuncios, hábitos y declaración');

select * from finish();
rollback;
