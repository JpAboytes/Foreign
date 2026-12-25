-- Foro con categorías y búsqueda.
-- Spec: docs/specs/2026-12-23-foro.md

-- ---------------------------------------------------------------------------
-- forum_categories: catálogo; se edita con SQL, no desde la app
-- ---------------------------------------------------------------------------
create table public.forum_categories (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 40),
  -- Nombre de un icono de Ionicons.
  icon text not null check (char_length(icon) between 1 and 60),
  position smallint not null default 0,
  -- Una categoría inactiva ya no se ofrece, pero se puede leer para nombrar las preguntas que la usan.
  is_active boolean not null default true
);
alter table public.forum_categories enable row level security;
create policy "forum_categories_select" on public.forum_categories for select to authenticated using (true);
revoke all on public.forum_categories from anon, authenticated;
grant select on public.forum_categories to authenticated;

insert into public.forum_categories (slug, name, icon, position) values
  ('vivienda', 'Vivienda', 'home-outline', 1),
  ('escuela', 'Escuela y trámites', 'school-outline', 2),
  ('transporte', 'Transporte', 'bus-outline', 3),
  ('salud', 'Salud', 'medkit-outline', 4),
  ('comida', 'Comida', 'restaurant-outline', 5),
  ('dinero', 'Dinero y trabajo', 'wallet-outline', 6),
  ('social', 'Vida social', 'people-outline', 7),
  ('otros', 'Otros', 'ellipsis-horizontal-circle-outline', 8);

-- El default cubre a las versiones instaladas que publican sin categoría.
alter table public.forum_questions
  add column category text not null default 'otros'
    references public.forum_categories (slug) on update cascade;
create index forum_questions_category_idx on public.forum_questions (category, created_at desc, id desc);
create index forum_questions_recent_idx on public.forum_questions (created_at desc, id desc);

-- ---------------------------------------------------------------------------
-- Texto buscable
-- ---------------------------------------------------------------------------
-- Minúsculas, sin acentos (conserva la ñ) y solo letras y números separados por un espacio. Quitar los signos
-- evita que el analizador tome «renta/depa» como una ruta de archivo.
create function private.search_normalize(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(
      lower(translate(normalize(coalesce(p_text, ''), NFC), 'ÁÉÍÓÚÜÑ', 'aeiouuñ')),
      'áàäâãéèëêíìïîóòöôõúùüûç',
      'aaaaaeeeeiiiiooooouuuuc'
    ),
    '[^a-z0-9ñ]+', ' ', 'g'
  ));
$$;

-- Raíces («rent») y palabras completas («renta»): con solo raíces, una palabra a medio escribir como «universi» no
-- coincidiría con «universidad» (raíz «univers»).
create function private.search_vector(p_text text)
returns tsvector
language sql
immutable
parallel safe
set search_path = ''
as $$
  select to_tsvector('pg_catalog.spanish'::regconfig, t) || to_tsvector('pg_catalog.simple'::regconfig, t)
  from (select private.search_normalize(p_text) as t) n;
$$;

-- Todas las palabras son obligatorias (`p_operator` '&') o basta una ('|'). Las palabras vacías («para», «de») se
-- ignoran, salvo que sean lo único que se busca. La última puede ir incompleta: vale su raíz o cualquier palabra que empiece igual.
create function private.search_query(p_text text, p_operator text default '&')
returns tsquery
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  words text[] := regexp_split_to_array(private.search_normalize(left(p_text, 100)), ' ');
  n int := cardinality(words);
  stem tsquery;
  term tsquery;
  result tsquery;
  only_stopwords boolean;
begin
  if words = array[''] then
    return null;
  end if;
  only_stopwords := numnode(plainto_tsquery('pg_catalog.spanish'::regconfig, array_to_string(words, ' '))) = 0;
  for i in 1..n loop
    stem := plainto_tsquery('pg_catalog.spanish'::regconfig, words[i]);
    if numnode(stem) = 0 then
      continue when not only_stopwords;
      term := (words[i] || case when i = n then ':*' else '' end)::tsquery;
    elsif i = n then
      term := stem || (words[i] || ':*')::tsquery;
    else
      term := stem;
    end if;
    result := case
      when result is null then term
      when p_operator = '|' then result || term
      else result && term
    end;
  end loop;
  return result;
end;
$$;

-- Unas palabras antes y después de la primera coincidencia.
create function private.search_excerpt(p_text text, p_query tsquery)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  with words as (
    -- Un enlace largo no debe dejar fuera la coincidencia.
    select case when char_length(w) > 30 and not is_hit then left(w, 30) || '…' else w end as w, i, is_hit
    from (select w, i, private.search_vector(w) @@ p_query as is_hit from regexp_split_to_table(btrim(p_text), '\s+') with ordinality as t(w, i)) x
  ),
  hit as (
    select coalesce(min(i) filter (where is_hit), 1) as i, max(i) as total from words
  )
  select case when min(words.i) > 1 then '… ' else '' end
    || left(string_agg(w, ' ' order by words.i), 200)
    || case when max(words.i) < min(hit.total) or char_length(string_agg(w, ' ')) > 200 then ' …' else '' end
  from words
  cross join hit
  where words.i between hit.i - 3 and hit.i + 18;
$$;

revoke all on function private.search_normalize(text) from public, anon;
revoke all on function private.search_vector(text) from public, anon;
revoke all on function private.search_query(text, text) from public, anon;
revoke all on function private.search_excerpt(text, tsquery) from public, anon;
-- Los índices y search_forum las evalúan con el rol de quien escribe o busca.
-- service_role no tenía acceso al esquema y sin él no podría insertar preguntas ni respuestas.
grant usage on schema private to service_role;
grant execute on function private.search_normalize(text) to authenticated, service_role;
grant execute on function private.search_vector(text) to authenticated, service_role;
grant execute on function private.search_query(text, text) to authenticated, service_role;
grant execute on function private.search_excerpt(text, tsquery) to authenticated, service_role;

create index forum_questions_search_idx on public.forum_questions using gin (private.search_vector(title));
create index forum_answers_search_idx on public.forum_answers using gin (private.search_vector(content));

-- ---------------------------------------------------------------------------
-- search_forum: la lista del foro y su búsqueda, por páginas
-- ---------------------------------------------------------------------------
-- Sin texto devuelve las preguntas recientes. Con texto, primero las que coinciden en la pregunta (match_rank 0) y
-- luego las que coinciden en una respuesta (1, con un fragmento). Omite lo de personas que bloqueó quien consulta.
-- Para la página siguiente se mandan match_rank, created_at e id de la última fila, tal como llegaron: created_at
-- trae microsegundos y convertirlo a Date en JavaScript los pierde.
-- Security invoker: respeta RLS.
create function public.search_forum(
  p_query text default null,
  p_category text default null,
  p_limit integer default 20,
  p_after_rank integer default null,
  p_after_created_at timestamptz default null,
  p_after_id uuid default null
)
returns table (
  id uuid,
  title text,
  category text,
  created_at timestamptz,
  author_id uuid,
  author_name text,
  author_photo_url text,
  answer_count bigint,
  match_rank integer,
  answer_excerpt text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_searching boolean := btrim(coalesce(p_query, '')) <> '';
  v_query tsquery;
  v_any tsquery;
begin
  if v_searching then
    v_query := private.search_query(p_query);
    -- Solo signos o emojis: no hay nada que buscar.
    if v_query is null then
      return;
    end if;
    v_any := private.search_query(p_query, '|');
  end if;

  return query
  with title_matches as materialized (
    select q.id as question_id
    from public.forum_questions q
    where v_searching and private.search_vector(q.title) @@ v_query
  ),
  matches as (
    select q.id as question_id, 0 as rank
    from public.forum_questions q
    where not v_searching
    union all
    select t.question_id, 0 from title_matches t
    union all
    select distinct a.question_id, 1
    from public.forum_answers a
    where v_searching
      and private.search_vector(a.content) @@ v_query
      and a.question_id not in (select t.question_id from title_matches t)
      and not exists (
        select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = a.user_id
      )
  ),
  page as (
    select q.id, q.title, q.category, q.created_at, q.user_id, m.rank
    from matches m
    join public.forum_questions q on q.id = m.question_id
    where (p_category is null or q.category = p_category)
      and not exists (
        select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = q.user_id
      )
      and (
        p_after_id is null
        or m.rank > p_after_rank
        or (m.rank = p_after_rank and (q.created_at, q.id) < (p_after_created_at, p_after_id))
      )
    order by m.rank, q.created_at desc, q.id desc
    limit v_limit
  )
  select
    page.id, page.title, page.category, page.created_at,
    author.id, author.name, author.photo_url,
    (select count(*) from public.forum_answers a where a.question_id = page.id),
    page.rank,
    case when page.rank = 1 then (
      select private.search_excerpt(a.content, v_any)
      from public.forum_answers a
      where a.question_id = page.id
        and private.search_vector(a.content) @@ v_query
        and not exists (
          select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = a.user_id
        )
      order by a.created_at desc, a.id
      limit 1
    ) end
  from page
  join public.profiles author on author.id = page.user_id
  order by page.rank, page.created_at desc, page.id desc;
end;
$$;
revoke all on function public.search_forum(text, text, integer, integer, timestamptz, uuid) from public, anon;
grant execute on function public.search_forum(text, text, integer, integer, timestamptz, uuid) to authenticated;
