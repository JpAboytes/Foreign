-- El alta no debe fallar por el filtro de contenido (Fase 4, Apple 1.2 / Google UGC).
--
-- Con 20261205000023 el trigger content_filter_check de public.profiles también corre dentro de
-- handle_new_user(). Si los metadatos del registro traen un nombre/origen/universidad/interés ofensivo,
-- GoTrue responde "Database error saving new user" (500, sin el hint) y la cuenta no se crea. Pasa con
-- quien salta el filtro del cliente y, peor, con altas de Google/Apple cuyo nombre coincide con la lista:
-- el usuario no puede registrarse y la app no puede explicarle por qué.
--
-- Ahora handle_new_user() descarta esos valores en lugar de fallar: name queda en '' (no nulo),
-- university/origin en null y se omiten los intereses ofensivos. El usuario completa su perfil después y
-- esas ediciones sí pasan por el trigger (el cliente muestra el mensaje con mapServerContentError).
-- El resto de la función es idéntico a 20261101000013.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_terms text := nullif(left(meta ->> 'terms_version', 20), '');
  v_name text := left(coalesce(meta ->> 'name', meta ->> 'full_name', ''), 100);
  v_university text := nullif(left(meta ->> 'university', 100), '');
  v_origin text := nullif(left(meta ->> 'origin', 100), '');
begin
  if private.contains_objectionable_content(v_name) then
    v_name := '';
  end if;
  if private.contains_objectionable_content(v_university) then
    v_university := null;
  end if;
  if private.contains_objectionable_content(v_origin) then
    v_origin := null;
  end if;

  insert into public.profiles (id, name, photo_url, university, origin, interests, terms_accepted_at, terms_version)
  values (
    new.id,
    v_name,
    meta ->> 'avatar_url',
    v_university,
    v_origin,
    case
      when jsonb_typeof(meta -> 'interests') = 'array'
        then array(
          select i
          from (
            select left(value, 50) as i, ord
            from jsonb_array_elements_text(meta -> 'interests') with ordinality as e(value, ord)
            order by ord
            limit 20
          ) x
          where not private.contains_objectionable_content(i)
          order by ord
        )
      else '{}'::text[]
    end,
    case when v_terms is not null then now() end,
    v_terms
  );
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
