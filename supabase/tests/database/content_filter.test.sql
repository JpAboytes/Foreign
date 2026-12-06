-- Pruebas del filtro de contenido en el servidor (20261205000023_content_filter_server.sql).
-- Las muestras de la función espejan MyApp/utils/__tests__/contentFilter.test.ts (incluidos los falsos
-- positivos tipo Scunthorpe). Cómo correrlas: ver supabase/tests/README.md
--   A = aaaaaaaa-..., B = bbbbbbbb-...

begin;
create extension if not exists pgtap with schema extensions;

select plan(86);

-- ---------------------------------------------------------------------------
-- Preparación (como postgres)
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'cf-a@test.invalid', '{"name":"Ana","terms_version":"2026-10"}'::jsonb, now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'cf-b@test.invalid', '{"name":"Beto","terms_version":"2026-10"}'::jsonb, now(), now());

insert into public.chat_sessions (id, mentor_id, student_id) values
  ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- ---------------------------------------------------------------------------
-- Lista y permisos
-- ---------------------------------------------------------------------------
select is((select count(*) from private.objectionable_terms)::int, 61,
  'la lista del servidor tiene los 61 términos de contentFilterTerms.ts');

-- ---------------------------------------------------------------------------
-- private.contains_objectionable_content: ofensivos (acentos, leet, repetidas, separadores, plurales, frases)
-- y limpios (falsos positivos conocidos)
-- ---------------------------------------------------------------------------
select ok(private.contains_objectionable_content('eres un pendejo'), 'ofensivo: eres un pendejo');
select ok(private.contains_objectionable_content('Qué CULERO eres'), 'ofensivo: Qué CULERO eres');
select ok(private.contains_objectionable_content('fuck you'), 'ofensivo: fuck you');
select ok(private.contains_objectionable_content('Te voy a matar mañana'), 'ofensivo: Te voy a matar mañana');
select ok(private.contains_objectionable_content('hijo de puta'), 'ofensivo: hijo de puta');
select ok(private.contains_objectionable_content('ojalá te mueras'), 'ofensivo: ojalá te mueras');
select ok(private.contains_objectionable_content('MARICÓN'), 'ofensivo: MARICÓN');
select ok(private.contains_objectionable_content('imbécil'), 'ofensivo: imbécil');
select ok(private.contains_objectionable_content('COÑO'), 'ofensivo: COÑO');
select ok(private.contains_objectionable_content('p3nd3j0'), 'ofensivo: p3nd3j0');
select ok(private.contains_objectionable_content('put@'), 'ofensivo: put@');
select ok(private.contains_objectionable_content('cul3r0'), 'ofensivo: cul3r0');
select ok(private.contains_objectionable_content('$h1t'), 'ofensivo: $h1t');
select ok(private.contains_objectionable_content('5h1t'), 'ofensivo: 5h1t');
select ok(private.contains_objectionable_content('v3rg4'), 'ofensivo: v3rg4');
select ok(private.contains_objectionable_content('putoooooo'), 'ofensivo: putoooooo');
select ok(private.contains_objectionable_content('pendeeejo'), 'ofensivo: pendeeejo');
select ok(private.contains_objectionable_content('p.u.t.o'), 'ofensivo: p.u.t.o');
select ok(private.contains_objectionable_content('p-e-n-d-e-j-o'), 'ofensivo: p-e-n-d-e-j-o');
select ok(private.contains_objectionable_content('p_u*t''o'), 'ofensivo: p_u*t''o');
select ok(private.contains_objectionable_content('p u t o'), 'ofensivo: p u t o');
select ok(private.contains_objectionable_content('eres puta!!!'), 'ofensivo: eres puta!!!');
select ok(private.contains_objectionable_content('"pendejo",'), 'ofensivo: "pendejo",');
select ok(private.contains_objectionable_content('son unos putos'), 'ofensivo: son unos putos');
select ok(private.contains_objectionable_content('maricones'), 'ofensivo: maricones');
select ok(private.contains_objectionable_content('puto puto PUTO'), 'ofensivo: puto puto PUTO');
select ok(private.contains_objectionable_content('Vete A La Verga'), 'ofensivo: Vete A La Verga');
select ok(private.contains_objectionable_content('chupame la verga'), 'ofensivo: chupame la verga');
select ok(private.contains_objectionable_content('kill yourself'), 'ofensivo: kill yourself');
select ok(private.contains_objectionable_content('I will kill you'), 'ofensivo: I will kill you');
select ok(private.contains_objectionable_content('t3 v0y 4 m4t4r'), 'ofensivo: t3 v0y 4 m4t4r');
select ok(private.contains_objectionable_content('Hola, eres un pendejo y ya'), 'ofensivo: Hola, eres un pendejo y ya');
select ok(not private.contains_objectionable_content(''), 'limpio: ');
select ok(not private.contains_objectionable_content('computadora'), 'limpio: computadora');
select ok(not private.contains_objectionable_content('disputa'), 'limpio: disputa');
select ok(not private.contains_objectionable_content('reputación'), 'limpio: reputación');
select ok(not private.contains_objectionable_content('Culiacán'), 'limpio: Culiacán');
select ok(not private.contains_objectionable_content('Me gusta mi computadora nueva'), 'limpio: Me gusta mi computadora nueva');
select ok(not private.contains_objectionable_content('Hay una disputa por la renta'), 'limpio: Hay una disputa por la renta');
select ok(not private.contains_objectionable_content('Estudio en Culiacán y Puebla'), 'limpio: Estudio en Culiacán y Puebla');
select ok(not private.contains_objectionable_content('Niger y Nigeria son países de África'), 'limpio: Niger y Nigeria son países de África');
select ok(not private.contains_objectionable_content('Classic assassin class, pass the assessment'), 'limpio: Classic assassin class, pass the assessment');
select ok(not private.contains_objectionable_content('Shitake y mushitos'), 'limpio: Shitake y mushitos');
select ok(not private.contains_objectionable_content('La puerta del cono de tráfico'), 'limpio: La puerta del cono de tráfico');
select ok(not private.contains_objectionable_content('Escribe tu reputa'), 'limpio: Escribe tu reputa');
select ok(not private.contains_objectionable_content('Voy a matar el tiempo leyendo'), 'limpio: Voy a matar el tiempo leyendo');
select ok(not private.contains_objectionable_content('Te voy a mostrar el campus'), 'limpio: Te voy a mostrar el campus');
select ok(not private.contains_objectionable_content('Hola, ¿alguien conoce una buena papelería cerca de la Facultad de Ingeniería?'), 'limpio: Hola, ¿alguien conoce una buena papelería cerca de la Facultad de Ingeniería?');
select ok(not private.contains_objectionable_content('¿Vas a morir de risa? 3 de 5 estrellas, 100% recomendado'), 'limpio: ¿Vas a morir de risa? 3 de 5 estrellas, 100% recomendado');
select ok(not private.contains_objectionable_content('pito'), 'limpio: pito');
select ok(not private.contains_objectionable_content('Es un cabrón buen amigo'), 'limpio: Es un cabrón buen amigo');
select ok(not private.contains_objectionable_content('a b c'), 'limpio: a b c');
select ok(not private.contains_objectionable_content('Voy a la u y luego al metro'), 'limpio: Voy a la u y luego al metro');
select ok(not private.contains_objectionable_content(null), 'null no coincide');

-- ---------------------------------------------------------------------------
-- Inserciones como usuario autenticado A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'role', 'authenticated')::text, true);

select throws_ok(
  $$insert into public.posts (user_id, caption) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eres un pendejo')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'posts: un caption ofensivo se rechaza con el mensaje es-MX');
select lives_ok(
  $$insert into public.posts (id, user_id, caption) values ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Hola, estudio en Culiacán')$$,
  'posts: un caption limpio se inserta');
select throws_ok(
  $$update public.posts set caption = 'p3nd3j0' where id = '10000000-0000-0000-0000-000000000001'$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'posts: editar el caption a algo ofensivo se rechaza');
select lives_ok(
  $$update public.posts set caption = 'Hola de nuevo' where id = '10000000-0000-0000-0000-000000000001'$$,
  'posts: editar el caption a algo limpio funciona');

select throws_ok(
  $$insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'qué culero')$$,
  'P0001', null, 'comments: un comentario ofensivo se rechaza');
select lives_ok(
  $$insert into public.comments (post_id, user_id, text) values ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'qué bonito lugar')$$,
  'comments: un comentario limpio se inserta');

select throws_ok(
  $$insert into public.forum_questions (user_id, title) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '¿Alguien más es un p u t o?')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'forum_questions: un título ofensivo se rechaza');
select lives_ok(
  $$insert into public.forum_questions (id, user_id, title) values ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '¿Dónde compro una computadora usada?')$$,
  'forum_questions: un título limpio se inserta');
select throws_ok(
  $$insert into public.forum_answers (question_id, user_id, content) values ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cállate hijo de puta')$$,
  'P0001', null, 'forum_answers: una respuesta ofensiva se rechaza');
select lives_ok(
  $$insert into public.forum_answers (id, question_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'En el tianguis del centro')$$,
  'forum_answers: una respuesta limpia se inserta');
select throws_ok(
  $$insert into public.forum_answer_comments (answer_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'fuck you')$$,
  'P0001', null, 'forum_answer_comments: un comentario ofensivo se rechaza');
select lives_ok(
  $$insert into public.forum_answer_comments (answer_id, user_id, content) values ('30000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Gracias por el dato')$$,
  'forum_answer_comments: un comentario limpio se inserta');

select throws_ok(
  $$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Te voy a matar')$$,
  'P0001', 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
  'messages: un mensaje ofensivo se rechaza');
select lives_ok(
  $$insert into public.messages (session_id, sender_id, text) values ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Te voy a mostrar el campus')$$,
  'messages: un mensaje limpio se inserta');
select throws_ok(
  $$update public.chat_sessions set last_message = 'eres puta' where id = '60000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'chat_sessions: un last_message ofensivo se rechaza');
select lives_ok(
  $$update public.chat_sessions set last_message = 'Te voy a mostrar el campus' where id = '60000000-0000-0000-0000-000000000001'$$,
  'chat_sessions: un last_message limpio se actualiza');

select throws_ok(
  $$insert into public.map_locations (created_by, title, description, latitude, longitude) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tacos', 'dueño pendejo', 19.4, -99.1)$$,
  'P0001', null, 'map_locations: una descripción ofensiva se rechaza');
select throws_ok(
  $$insert into public.map_locations (created_by, title, description, latitude, longitude) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tacos de put0', '', 19.4, -99.1)$$,
  'P0001', null, 'map_locations: un título ofensivo se rechaza');
select lives_ok(
  $$insert into public.map_locations (id, created_by, title, description, latitude, longitude) values ('50000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tacos El Güero', 'Ricos y baratos', 19.4, -99.1)$$,
  'map_locations: un lugar limpio se inserta');

select throws_ok(
  $$update public.profiles set name = 'Pendejo' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'P0001', null, 'profiles: un nombre ofensivo se rechaza');
select throws_ok(
  $$update public.profiles set interests = array['cine', 'v3rg4'] where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'P0001', null, 'profiles: un interés ofensivo dentro del arreglo se rechaza');
select throws_ok(
  $$update public.profiles set university = 'Universidad de put@s' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'P0001', null, 'profiles: una universidad ofensiva se rechaza');
select lives_ok(
  $$update public.profiles set name = 'Ana María', origin = 'Culiacán', interests = array['cine', 'computadoras'] where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'profiles: valores limpios se guardan');

-- ---------------------------------------------------------------------------
-- Permisos sobre private.*: el cliente no puede leer la lista ni llamar a la función
-- ---------------------------------------------------------------------------
select throws_ok($$select * from private.objectionable_terms$$, '42501', null,
  'authenticated no puede leer private.objectionable_terms');
select throws_ok($$select private.contains_objectionable_content('hola')$$, '42501', null,
  'authenticated no puede ejecutar private.contains_objectionable_content');

-- ---------------------------------------------------------------------------
-- Datos viejos y registro (como postgres)
-- ---------------------------------------------------------------------------
reset role;

-- Un caption ofensivo ya existente (anterior al filtro) no bloquea editar otras columnas.
alter table public.posts disable trigger content_filter_check;
insert into public.posts (id, user_id, caption) values
  ('10000000-0000-0000-0000-000000000009', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'texto viejo pendejo');
alter table public.posts enable trigger content_filter_check;
select lives_ok(
  $$update public.posts set image_url = 'https://example.invalid/x.jpg' where id = '10000000-0000-0000-0000-000000000009'$$,
  'posts: editar otra columna de una fila con contenido viejo ofensivo no falla');
select lives_ok(
  $$update public.posts set caption = 'texto viejo pendejo' where id = '10000000-0000-0000-0000-000000000009'$$,
  'posts: reescribir el mismo valor (sin cambio) no falla');

-- handle_new_user (20261206000024): los metadatos ofensivos se descartan y el alta no falla.
select lives_ok(
  $$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            'cf-c@test.invalid',
            '{"name":"Puto el que lo lea","origin":"p.e.n.d.e.j.o","university":"UNAM",
              "interests":["Fútbol","fuck","Música"],"terms_version":"2026-11-01"}'::jsonb, now(), now())$$,
  'registro: metadatos ofensivos no hacen fallar el alta');
select is(
  (select row(name, origin, university, interests)::text from public.profiles where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  row(''::text, null::text, 'UNAM'::text, array['Fútbol', 'Música']::text[])::text,
  'registro: se descartan nombre, origen e intereses ofensivos y se conserva lo limpio');
select is(
  (select terms_version from public.profiles where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  '2026-11-01',
  'registro: el resto del perfil (términos) se guarda igual');
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'cf-d@test.invalid', '{"full_name":"Ana López","origin":"Culiacán"}'::jsonb, now(), now());
select is(
  (select row(name, origin)::text from public.profiles where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  row('Ana López'::text, 'Culiacán'::text)::text,
  'registro: nombre (full_name de OAuth) y origen limpios se conservan');

select * from finish();
rollback;
