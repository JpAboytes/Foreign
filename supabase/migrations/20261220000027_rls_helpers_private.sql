-- Helpers de RLS fuera de la API (advisor authenticated_security_definer_function_executable).
--
-- public.is_blocked_pair(uuid, uuid) e public.is_chat_participant(uuid) son helpers de políticas RLS y
-- no deben poder llamarse por /rest/v1/rpc. public.is_admin() también es helper de políticas, pero el
-- cliente la llama (userService.ts: supabase.rpc('is_admin')), así que se mueve a private y queda un
-- wrapper en public.
--
-- Diseño:
-- * ALTER FUNCTION ... SET SCHEMA conserva OID, security definer, search_path = '' y ACL. Las políticas
--   (incluidas las de storage.objects) guardan la función por OID, así que siguen funcionando sin tocarlas.
-- * Funciones con cuerpo plpgsql/sql que las llaman POR NOMBRE: solo public.admin_list_users() y
--   public.admin_delete_user(uuid) (ambas de 20261027000010_admin_settings.sql, llaman public.is_admin()).
--   Se recrean aquí apuntando a private.is_admin(). CREATE OR REPLACE conserva los grants (admin_delete_user
--   sigue sin EXECUTE para authenticated, ver 20261110000018). Ninguna otra función/trigger las referencia
--   (accept_raite, notify_admins_on_report, triggers de chat, handle_new_user: revisadas, no las usan).
-- * Las políticas son todas `to authenticated`, así que solo authenticated necesita USAGE sobre private; anon
--   no evalúa esas políticas y no recibe USAGE (public.is_admin() sigue dando 42501 a anon).
-- * private no está en [api] schemas de config.toml (ni en el remoto), así que PostgREST no lo expone: tener
--   USAGE + EXECUTE ahí solo permite llamarlas desde SQL (políticas, wrapper), no por la API.
-- * private.objectionable_terms sigue sin grants y con RLS sin políticas; las funciones del filtro de contenido
--   se dejan sin EXECUTE para public/anon/authenticated (aquí se cierran también los helpers filter_*, que
--   conservaban el EXECUTE por defecto a public).
-- * El wrapper public.is_admin() es SECURITY INVOKER: corre con los permisos del llamador, por eso este necesita
--   EXECUTE en private.is_admin(); la lógica de seguridad (lectura de user_roles) sigue en la función definer.
--
-- Nota sobre 20261114000020_merge_permissive_policies.sql (no aplicada en remoto; no se edita): hace
-- `create policy ... public.is_admin()` / public.is_chat_participant por nombre. En una base limpia (CI) corre
-- antes que esta migración y es válida. Si el dueño la aplica en remoto DESPUÉS de esta, public.is_admin()
-- resuelve al wrapper invoker (funciona igual), pero public.is_chat_participant(...) ya no existe y esa
-- migración fallaría: antes de aplicarla en remoto hay que cambiarla a private.is_chat_participant.

create schema if not exists private;

-- USAGE para que las políticas evaluadas como authenticated resuelvan private.*.
grant usage on schema private to authenticated;

-- Nada ejecutable por defecto en private; solo se concede lo necesario abajo.
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Mover los helpers
-- ---------------------------------------------------------------------------
alter function public.is_blocked_pair(uuid, uuid) set schema private;
alter function public.is_chat_participant(uuid) set schema private;
alter function public.is_admin() set schema private;

-- Las políticas (evaluadas como authenticated) necesitan EXECUTE; anon no.
revoke all on function private.is_blocked_pair(uuid, uuid) from public, anon;
revoke all on function private.is_chat_participant(uuid) from public, anon;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function private.is_chat_participant(uuid) to authenticated;
grant execute on function private.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Wrapper para el cliente (supabase.rpc('is_admin'))
-- ---------------------------------------------------------------------------
create function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.is_admin() $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Funciones que llamaban public.is_admin() por nombre: ahora private.is_admin()
-- (cuerpos idénticos a 20261027000010_admin_settings.sql salvo esa llamada)
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  name text,
  photo_url text,
  university text,
  created_at timestamptz,
  is_mentor boolean,
  is_admin boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  return query
    select
      p.id,
      u.email::text,
      p.name,
      p.photo_url,
      p.university,
      p.created_at,
      exists (select 1 from public.mentors m where m.user_id = p.id),
      exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
    from public.profiles p
    join auth.users u on u.id = p.id;
end;
$$;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'No puedes eliminar tu propia cuenta desde el panel' using errcode = '22023';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception 'No se puede eliminar a un administrador' using errcode = '22023';
  end if;

  delete from auth.users where id = p_user_id;
end;
$$;
