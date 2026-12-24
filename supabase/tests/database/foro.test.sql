-- Foro con categorías y búsqueda (20261223000034): forum_categories, categoría por pregunta y search_forum.
--   A = quien consulta. B y C escriben; D está bloqueado por A.
begin;
create extension if not exists pgtap with schema extensions;
select plan(54);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000034')::uuid$$;
create function public.__q(n int) returns uuid language sql immutable as
  $$select ('34000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated')::text, true)$$;
-- Preguntas de esta prueba que devuelve una búsqueda, en orden: '1,2,3'.
create function public.__busca(p_query text, p_category text default null) returns text language sql stable as
  $$select coalesce(string_agg(right(id::text, 4)::int::text, ',' order by ord), '')
    from (select id, row_number() over () as ord from public.search_forum(p_query, p_category, 50)) s
    where id::text like '34000000-%'$$;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'foro-' || l || '@test.invalid', json_build_object('name', n)::jsonb, now(), now()
from (values ('a', 'Ana'), ('b', 'Beto'), ('c', 'Caro'), ('d', 'Dani')) as t(l, n);
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('a'), public.__uid('d'));

insert into public.forum_questions (id, user_id, title, category, created_at) values
  (public.__q(1), public.__uid('b'), '¿Dónde hay un médico zzforo?', 'salud', '2026-01-01'),
  (public.__q(2), public.__uid('b'), 'Busco departamento zzforo para la RENTA', 'vivienda', '2026-01-02'),
  (public.__q(3), public.__uid('c'), '¿Qué camión zzforo me deja cerca?', 'transporte', '2026-01-03'),
  (public.__q(4), public.__uid('c'), 'Trámite zzforo de la beca', 'escuela', '2026-01-04'),
  (public.__q(5), public.__uid('d'), 'Renta zzforo de un bloqueado', 'vivienda', '2026-01-05'),
  (public.__q(6), public.__uid('b'), 'Cuartos/estudios zzforo en www.ejemplo.com', 'vivienda', '2026-01-06'),
  (public.__q(7), public.__uid('b'), 'Baños zzforo limpios', 'otros', '2026-01-07');
insert into public.forum_answers (question_id, user_id, content, created_at) values
  (public.__q(3), public.__uid('b'), 'Uno dos tres cuatro cinco seis siete ocho, conviene rentar bicicleta y listo', '2026-02-01'),
  (public.__q(2), public.__uid('b'), 'Pregunta por la renta en el centro', '2026-02-01'),
  (public.__q(4), public.__uid('d'), 'Pregunta secreta sobre jirafas', '2026-02-01'),
  (public.__q(4), public.__uid('b'), 'Solo ventanilla', '2026-02-01'),
  (public.__q(4), public.__uid('c'), 'Lleva la credencial', '2026-02-01');

-- Categorías
select is((select count(*) from public.forum_categories where is_active)::int, 8, 'hay ocho categorías activas');
set local role authenticated;
select public.__as('a');
select is((select name from public.forum_categories where slug = 'escuela'), 'Escuela y trámites', 'se leen con sesión');
select throws_ok($$insert into public.forum_categories (slug, name, icon) values ('x', 'X', 'x')$$, '42501', null, 'nadie crea categorías desde la app');
select throws_ok($$update public.forum_categories set name = 'X'$$, '42501', null, 'nadie las edita');
select throws_ok($$delete from public.forum_categories$$, '42501', null, 'nadie las borra');

-- Publicar
select lives_ok($$insert into public.forum_questions (id, user_id, title) values (public.__q(8), public.__uid('a'), 'Versión anterior')$$, 'se publica sin categoría');
select is((select category from public.forum_questions where id = public.__q(8)), 'otros', 'sin categoría queda en Otros');
select lives_ok($$insert into public.forum_questions (id, user_id, title, category) values (public.__q(9), public.__uid('a'), 'Con categoría', 'comida')$$, 'se publica con categoría');
select throws_ok($$insert into public.forum_questions (user_id, title, category) values (public.__uid('a'), 'Hola', 'no-existe')$$, '23503', null, 'una categoría inexistente se rechaza');
select throws_ok($$insert into public.forum_questions (user_id, title, category) values (public.__uid('a'), 'Hola', null)$$, '23502', null, 'una categoría nula se rechaza');
select throws_ok($$insert into public.forum_questions (user_id, title, category) values (public.__uid('b'), 'Hola', 'comida')$$, '42501', null, 'no se publica a nombre de otra persona');
update public.forum_questions set category = 'salud' where id = public.__q(9);
select is((select category from public.forum_questions where id = public.__q(9)), 'comida', 'la categoría no se cambia después');
reset role;
delete from public.forum_questions where id in (public.__q(8), public.__q(9));
set local role authenticated;

-- Lista sin texto
select is(public.__busca(null), '7,6,4,3,2,1', 'sin texto: recientes primero y sin bloqueados');
select is(public.__busca('   '), '7,6,4,3,2,1', 'solo espacios equivale a no buscar');
select is(public.__busca(null, 'vivienda'), '6,2', 'filtra por categoría');
select is(public.__busca(null, 'no-existe'), '', 'una categoría inexistente no da resultados');

-- Búsqueda
select is(public.__busca('zzforo medico'), '1', 'medico encuentra médico');
select is(public.__busca('zzforo MÉDICOS'), '1', 'ignora mayúsculas, acentos y plural');
select is(public.__busca('zzforo depa'), '2', 'depa encuentra departamento');
select is(public.__busca('zzforo departamen'), '2', 'la última palabra puede ir incompleta');
select is(public.__busca('departamento zzforo para'), '2', 'una palabra vacía al final no quita resultados');
select is(public.__busca('zzforo rentar'), '2', 'rentar encuentra renta, sin el bloqueado');
select is(public.__busca('zzforo estudio'), '6', 'encuentra palabras unidas por una diagonal');
select is(public.__busca('zzforo ejemplo'), '6', 'encuentra una palabra dentro de una dirección web');
select is(public.__busca('zzforo baños'), '7', 'conserva la ñ');
select is(public.__busca('zzforo medico beca'), '', 'deben estar todas las palabras');
select is(public.__busca('rentar'), '2,3', 'primero la coincidencia en la pregunta, luego en la respuesta, sin repetir');
select is(public.__busca('bicicleta conviene'), '3', 'todas las palabras en una misma respuesta');
select is(public.__busca('ventanilla credencial'), '', 'no junta palabras de respuestas distintas');
select is(public.__busca('jirafas'), '', 'no coincide por la respuesta de alguien bloqueado');
select is(public.__busca('rentar', 'transporte'), '3', 'combina texto y categoría');
select is(public.__busca('¿?!'), '', 'solo signos no devuelve toda la lista');
select is(public.__busca('renta'' | & ! :* ('), '2,3', 'los operadores de búsqueda se toman como texto');
select is(public.__busca('para'), '2', 'una palabra vacía sola se busca tal cual');
select is(public.__busca('para la'), '2', 'varias palabras vacías se buscan tal cual');
select ok(private.search_excerpt('Uno dos tres cuatro https://www.ejemplo.com/groups/foraneos-monterrey/birria-barata aquí', private.search_query('birria', '|')) like '%birria%',
  'una coincidencia dentro de un enlace largo se ve en el fragmento');
select is(
  (select string_agg(left(w, n), ',')
   from unnest(array['universidad', 'comida', 'seguridad', 'estacionamiento', 'recomendaciones', 'viviendo', 'inscripción']) w,
        generate_series(2, char_length(w)) n
   where not private.search_vector('Sobre ' || w) @@ private.search_query(left(w, n))),
  null, 'cada palabra se encuentra en cualquier punto mientras se escribe');
select ok(private.search_excerpt('Aquí ' || repeat('https://maps.ejemplo.com/', 20) || ' venden birria', private.search_query('birria', '|')) like '%venden birria',
  'un enlace largo no saca la coincidencia del fragmento');
select ok(private.search_excerpt(repeat(repeat('x', 50) || ' ', 9) || 'birria ' || repeat('y ', 300), private.search_query('birria', '|')) like '%birria%',
  'el corte del fragmento conserva la coincidencia');

-- Datos de cada fila
select results_eq(
  $$select match_rank, answer_excerpt, author_name, category, answer_count from public.search_forum('bicicleta')$$,
  $$values (1, '… ocho, conviene rentar bicicleta y listo', 'Caro', 'transporte', 1::bigint)$$,
  'la coincidencia en una respuesta trae el fragmento');
select ok((select answer_excerpt is null and match_rank = 0 from public.search_forum('zzforo depa')), 'la coincidencia en la pregunta no trae fragmento');
select public.__as('d');
select is(public.__busca('jirafas'), '4', 'quien no bloqueó sí ve la coincidencia');

-- Páginas: 120 preguntas, varias con la misma fecha
reset role;
insert into public.forum_questions (user_id, title, category, created_at)
select public.__uid('b'), 'Paginada zzpagina ' || n, 'social', timestamptz '2026-03-01' + (n / 7) * interval '1 microsecond'
from generate_series(1, 116) n;
insert into public.forum_questions (id, user_id, title, category, created_at)
select public.__q(100 + n), public.__uid('c'), 'Otra cosa', 'social', timestamptz '2026-03-01' + n * interval '1 day'
from generate_series(1, 4) n;
insert into public.forum_answers (question_id, user_id, content)
select public.__q(100 + n), public.__uid('b'), 'zzpagina' from generate_series(1, 4) n;
create function public.__paginas(p_query text) returns uuid[] language plpgsql as $$
declare
  todo uuid[] := '{}'; pagina uuid[]; r int; c timestamptz; i uuid;
begin
  for vuelta in 1..20 loop
    select array_agg(id order by ord), (array_agg(match_rank order by ord desc))[1],
           (array_agg(created_at order by ord desc))[1], (array_agg(id order by ord desc))[1]
      into pagina, r, c, i
      from (select *, row_number() over () as ord from public.search_forum(p_query, 'social', 20, r, c, i)) p;
    exit when pagina is null;
    todo := todo || pagina;
  end loop;
  return todo;
end $$;
set local role authenticated;
select public.__as('a');
select is((select count(*) from public.search_forum(null, 'social'))::int, 20, 'la página es de 20');
select is(cardinality(public.__paginas(null)), 120, 'la lista llega hasta la última pregunta');
select is((select count(distinct x) from unnest(public.__paginas(null)) x)::int, 120, 'la lista no repite');
select is(cardinality(public.__paginas('zzpagina')), 120, 'la búsqueda llega hasta el último resultado');
select is((select count(distinct x) from unnest(public.__paginas('zzpagina')) x)::int, 120, 'la búsqueda no repite');
select is((public.__paginas('zzpagina'))[117:120], array[public.__q(104), public.__q(103), public.__q(102), public.__q(101)],
  'las coincidencias en respuestas van al final aunque sean más recientes');
select is((select count(*) from public.search_forum(null, 'social', 1000))::int, 50, 'una página nunca pasa de 50');

-- Sin sesión
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select * from public.forum_categories$$, '42501', null, 'sin sesión no se leen categorías');
select throws_ok($$select * from public.search_forum()$$, '42501', null, 'sin sesión no se busca');
reset role;

-- Cargas de contenido con la clave de servidor
set local role service_role;
select lives_ok($$insert into public.forum_questions (id, user_id, title) values (public.__q(200), public.__uid('b'), 'Cargada')$$, 'service_role carga preguntas');
select lives_ok($$insert into public.forum_answers (question_id, user_id, content) values (public.__q(200), public.__uid('b'), 'Cargada')$$, 'service_role carga respuestas');
reset role;

-- Una categoría nueva o renombrada llega por la base
insert into public.forum_categories (slug, name, icon, position) values ('mascotas', 'Mascotas', 'paw-outline', 9);
set local role authenticated;
select public.__as('a');
select is((select name from public.forum_categories where slug = 'mascotas'), 'Mascotas', 'una categoría agregada en la base se lee');
reset role;

select * from finish();
rollback;
