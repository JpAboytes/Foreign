-- El token de push identifica al teléfono, y quien inicia sesión en él pasa a ser su dueño.
-- Antes, si la sesión anterior terminaba sin borrar el token (sin red, sesión vencida), el upsert de la app chocaba con
-- la fila de la otra cuenta y RLS lo rechazaba: la cuenta nueva no recibía push y el teléfono seguía mostrando los de la
-- anterior, con el texto de sus mensajes.
-- Se borra la fila ajena antes de insertar. Si el alta no pasa RLS (p. ej. a nombre de otra persona), todo se deshace.
-- security definer porque nadie puede borrar tokens ajenos desde el cliente.
create or replace function private.release_push_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_tokens where token = new.token and user_id <> new.user_id;
  return new;
end;
$$;
revoke all on function private.release_push_token() from public, anon, authenticated;

create or replace trigger push_tokens_release
  before insert on public.push_tokens
  for each row execute function private.release_push_token();
