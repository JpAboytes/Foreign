-- Filtro de contenido ofensivo en el servidor (Fase 4, Apple 1.2 / Google UGC).
--
-- El filtro del cliente (MyApp/utils/contentFilter.ts) se puede saltar llamando a la API REST con el
-- token del usuario. Esta migración repite la misma lógica en Postgres y la aplica con triggers BEFORE
-- INSERT OR UPDATE en las columnas de texto libre que escribe el usuario.
--
-- Decisiones:
-- * La lista vive en la tabla private.objectionable_terms (mismos términos que
--   MyApp/utils/contentFilterTerms.ts). Se puede actualizar con SQL sin publicar la app; mantén ambas
--   listas sincronizadas (el cliente da el mensaje temprano, el servidor es la barrera real).
-- * El esquema `private` no está en [api] schemas, así que PostgREST no lo expone; además se revoca todo
--   a anon/authenticated y la tabla tiene RLS activado sin políticas.
-- * Las funciones son SECURITY DEFINER (el usuario que inserta no puede leer private.*) con search_path ''.
-- * Se aplica a TODOS los roles, incluido service_role y los caminos de admin: no hay bypass. Si un admin
--   necesita escribir algo a la fuerza: `alter table ... disable trigger content_filter_check` en una
--   transacción de mantenimiento.
-- * Excepción consciente a revisar: handle_new_user() crea el perfil desde raw_user_meta_data del registro.
--   El trigger de profiles también corre ahí; un nombre/origen/universidad/interés ofensivo hace fallar el
--   alta con "Database error saving new user" (el cliente ya filtra antes con un mensaje claro en
--   services/auth.ts). Solo afecta a quien salte el cliente (o a un nombre de OAuth que coincida con la lista).
-- * En UPDATE solo se revisa la columna si su valor cambió, así los datos viejos no bloquean otras ediciones.
-- * Error: SQLSTATE P0001, mensaje es-MX, HINT 'objectionable_content' (PostgREST lo devuelve en `hint`).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Lista de términos
-- ---------------------------------------------------------------------------
create table if not exists private.objectionable_terms (
  term text primary key check (term = lower(btrim(term)) and term <> ''),
  created_at timestamptz not null default now()
);
alter table private.objectionable_terms enable row level security;
revoke all on private.objectionable_terms from public, anon, authenticated;
comment on table private.objectionable_terms is
  'Términos del filtro de contenido (espejo de MyApp/utils/contentFilterTerms.ts). Minúsculas; frases con espacios.';

insert into private.objectionable_terms (term) values
  -- Insultos
  ('pendejo'),
  ('pendeja'),
  ('culero'),
  ('culera'),
  ('imbecil'),
  ('gilipollas'),
  ('malparido'),
  ('malparida'),
  ('lameculos'),
  ('hdp'),
  ('hijo de puta'),
  ('hijo de la chingada'),
  ('hijodeputa'),
  ('hijueputa'),
  ('hijoeputa'),
  ('puta'),
  ('puto'),
  ('putita'),
  ('putito'),
  ('maricon'),
  ('marica'),
  ('joto'),
  ('mongolo'),
  -- Sexual
  ('verga'),
  ('coño'),
  ('pajero'),
  ('chupamela'),
  ('mamamela'),
  ('chupame la verga'),
  ('vete a la verga'),
  ('chinga tu madre'),
  ('chingatumadre'),
  -- Amenazas
  ('te voy a matar'),
  ('voy a matarte'),
  ('te voy a asesinar'),
  ('te voy a violar'),
  ('voy a violarte'),
  ('te voy a partir la madre'),
  ('te voy a pegar un tiro'),
  ('ojala te mueras'),
  ('matate'),
  ('suicidate'),
  -- Ingles
  ('fuck'),
  ('fucker'),
  ('fucking'),
  ('motherfucker'),
  ('shit'),
  ('shithead'),
  ('bitch'),
  ('asshole'),
  ('dickhead'),
  ('cunt'),
  ('whore'),
  ('slut'),
  ('nigger'),
  ('nigga'),
  ('faggot'),
  ('retard'),
  ('kill yourself'),
  ('i will kill you'),
  ('i will rape you')
on conflict (term) do nothing;

-- ---------------------------------------------------------------------------
-- Funciones auxiliares (espejo de contentFilter.ts)
-- ---------------------------------------------------------------------------

-- normalize(): minúsculas, sin acentos (conserva la ñ), leetspeak resuelto y solo letras.
-- Se usa translate() (sin la extensión unaccent). Las mayúsculas acentuadas se listan aparte para no
-- depender del locale de lower().
create or replace function private.filter_normalize(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(
    translate(
      translate(
        lower(translate(coalesce(p_text, ''), 'Ñ', 'ñ')),
        'ÁÀÄÂÃÅÉÈËÊÍÌÏÎÓÒÖÔÕØÚÙÜÛÝÇáàäâãåéèëêíìïîóòöôõøúùüûýÿç',
        'aaaaaaeeeeiiiioooooouuuuyc' || 'aaaaaaeeeeiiiioooooouuuuyyc'
      ),
      '43105@$',
      'aeiosas'
    ),
    '[^a-zñ]', '', 'g'
  );
$$;

-- "Runs": letras distintas consecutivas + cuántas veces se repite cada una. Coincide si las letras
-- colapsadas son iguales y cada racha del texto >= la del término ("putoooo" ~ "puto"; "nigger" !~ "niger").
create or replace function private.filter_runs_match(p_text text, p_term text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  t_counts int[];
  w_counts int[];
  i int;
begin
  if p_text = '' or p_term = '' or left(p_text, 1) <> left(p_term, 1) then
    return false;
  end if;
  if regexp_replace(p_text, '(.)\1+', '\1', 'g') <> regexp_replace(p_term, '(.)\1+', '\1', 'g') then
    return false;
  end if;
  select array_agg(length(m[1]) order by ord) into t_counts
    from regexp_matches(p_text, '((.)\2*)', 'g') with ordinality as r(m, ord);
  select array_agg(length(m[1]) order by ord) into w_counts
    from regexp_matches(p_term, '((.)\2*)', 'g') with ordinality as r(m, ord);
  for i in 1..coalesce(array_length(w_counts, 1), 0) loop
    if t_counts[i] < w_counts[i] then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Una entrada es una o más formas alternativas normalizadas separadas por '|' (solo contienen letras).
-- Coincide con una palabra del término si alguna forma, o su singular (-s, -es), coincide en runs.
create or replace function private.filter_entry_matches(p_entry text, p_word text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  f text;
begin
  foreach f in array string_to_array(p_entry, '|') loop
    if f = '' then continue; end if;
    if private.filter_runs_match(f, p_word) then return true; end if;
    if char_length(f) > 3 and right(f, 1) = 's'
       and private.filter_runs_match(left(f, -1), p_word) then return true; end if;
    if char_length(f) > 4 and right(f, 2) = 'es'
       and private.filter_runs_match(left(f, -2), p_word) then return true; end if;
  end loop;
  return false;
end;
$$;

-- Formas de un trozo ("p.u-t.o"): todo junto sin separadores + cada parte por separado.
create or replace function private.filter_alternatives(p_chunk text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(string_agg(f, '|'), '')
  from (
    select private.filter_normalize(regexp_replace(p_chunk, $re$[.\-_*'’·]$re$, '', 'g')) as f
    union
    select private.filter_normalize(part)
    from unnest(regexp_split_to_array(p_chunk, $re$[.\-_*'’·]$re$)) as part
  ) x
  where f <> '';
$$;

-- ---------------------------------------------------------------------------
-- contains_objectionable_content(text)
-- ---------------------------------------------------------------------------
create or replace function private.contains_objectionable_content(p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Carácter de palabra: todo menos espacios, signos y separadores (. - _ * ' ’ ·). Conserva @ y $.
  wc constant text := $re$[^\s.\-_*'’·!"#%&()+,/:;<=>?\[\\\]^`{|}~¿¡«»“”‘…—–]$re$;
  sep constant text := $re$[.\-_*'’·]$re$;
  chunk_re text := '(' || wc || '+(?:' || sep || wc || '+)*)(\s+(?=' || wc || '))?';
  chunks text[] := '{}';
  joinable boolean[] := '{}';   -- el trozo va seguido solo de espacios y luego otro trozo
  entries text[] := '{}';
  term_words text[];
  m text[];
  n int;
  i int;
  j int;
  k int;
  w int;
  ok boolean;
  joined text;
  t record;
begin
  if p_text is null or p_text = '' then
    return false;
  end if;

  for m in select regexp_matches(p_text, chunk_re, 'g') loop
    chunks := chunks || m[1];
    joinable := joinable || (m[2] is not null);
  end loop;
  n := coalesce(array_length(chunks, 1), 0);
  if n = 0 then
    return false;
  end if;

  -- Letras sueltas separadas por espacios ("p u t o"): se juntan si son 3 o más.
  i := 1;
  while i <= n loop
    j := i;
    while j <= n and char_length(chunks[j]) = 1 and (j = i or joinable[j - 1]) loop
      j := j + 1;
    end loop;
    if j - i >= 3 then
      joined := '';
      for k in i..j - 1 loop
        joined := joined || chunks[k];
      end loop;
      entries := entries || private.filter_normalize(joined);
      i := j;
    else
      entries := entries || private.filter_alternatives(chunks[i]);
      i := i + 1;
    end if;
  end loop;

  n := array_length(entries, 1);  -- las letras sueltas unidas reducen el número de entradas

  for t in select term from private.objectionable_terms loop
    term_words := array(
      select private.filter_normalize(word) from unnest(string_to_array(t.term, ' ')) as word
    );
    w := coalesce(array_length(term_words, 1), 0);
    if w = 0 or array_position(term_words, '') is not null then
      continue;
    end if;
    for i in 1..n - w + 1 loop
      ok := true;
      for k in 1..w loop
        if not private.filter_entry_matches(entries[i + k - 1], term_words[k]) then
          ok := false;
          exit;
        end if;
      end loop;
      if ok then
        return true;
      end if;
    end loop;
  end loop;
  return false;
end;
$$;
revoke all on function private.contains_objectionable_content(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trigger genérico: TG_ARGV = columnas de texto (text o text[]) a revisar.
-- ---------------------------------------------------------------------------
create or replace function private.reject_objectionable_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  col text;
  newv jsonb;
  item text;
begin
  foreach col in array tg_argv loop
    newv := to_jsonb(new) -> col;
    if newv is null or jsonb_typeof(newv) = 'null' then
      continue;
    end if;
    if tg_op = 'UPDATE' and newv is not distinct from (to_jsonb(old) -> col) then
      continue;
    end if;

    if jsonb_typeof(newv) = 'array' then
      for item in select jsonb_array_elements_text(newv) loop
        if private.contains_objectionable_content(item) then
          raise exception 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
            using errcode = 'P0001', hint = 'objectionable_content', detail = col;
        end if;
      end loop;
    elsif private.contains_objectionable_content(newv #>> '{}') then
      raise exception 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
        using errcode = 'P0001', hint = 'objectionable_content', detail = col;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.reject_objectionable_content() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggers (una tabla = las mismas columnas que filtra el cliente en services/)
-- ---------------------------------------------------------------------------
-- profiles: name, origin, university, interests (services/auth.ts, userService.ts)
drop trigger if exists content_filter_check on public.profiles;
create trigger content_filter_check
  before insert or update of name, origin, university, interests on public.profiles
  for each row execute function private.reject_objectionable_content('name', 'origin', 'university', 'interests');

-- posts.caption (postService.ts)
drop trigger if exists content_filter_check on public.posts;
create trigger content_filter_check
  before insert or update of caption on public.posts
  for each row execute function private.reject_objectionable_content('caption');

-- comments.text (commentService.ts)
drop trigger if exists content_filter_check on public.comments;
create trigger content_filter_check
  before insert or update of text on public.comments
  for each row execute function private.reject_objectionable_content('text');

-- forum_questions.title (forumService.ts)
drop trigger if exists content_filter_check on public.forum_questions;
create trigger content_filter_check
  before insert or update of title on public.forum_questions
  for each row execute function private.reject_objectionable_content('title');

-- forum_answers.content
drop trigger if exists content_filter_check on public.forum_answers;
create trigger content_filter_check
  before insert or update of content on public.forum_answers
  for each row execute function private.reject_objectionable_content('content');

-- forum_answer_comments.content
drop trigger if exists content_filter_check on public.forum_answer_comments;
create trigger content_filter_check
  before insert or update of content on public.forum_answer_comments
  for each row execute function private.reject_objectionable_content('content');

-- messages.text (chatService.ts sendMessage)
drop trigger if exists content_filter_check on public.messages;
create trigger content_filter_check
  before insert or update of text on public.messages
  for each row execute function private.reject_objectionable_content('text');

-- chat_sessions.last_message (startChatSession: mensaje inicial; sendMessage lo actualiza)
drop trigger if exists content_filter_check on public.chat_sessions;
create trigger content_filter_check
  before insert or update of last_message on public.chat_sessions
  for each row execute function private.reject_objectionable_content('last_message');

-- map_locations: title, description (mapService.ts, locationService.ts)
drop trigger if exists content_filter_check on public.map_locations;
create trigger content_filter_check
  before insert or update of title, description on public.map_locations
  for each row execute function private.reject_objectionable_content('title', 'description');
