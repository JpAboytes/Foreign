-- La fecha la pone el servidor. Los clientes podían escribir created_at, así que alguien podía publicar con fecha de 2099
-- y quedarse hasta arriba del inicio de todos, o fechar un mensaje en el pasado. Además la app manda last_message_at con
-- el reloj del teléfono: con la hora mal puesta, la conversación salía en el lugar equivocado para los dos.
-- Se corrige el valor sin dar error, para que sigan funcionando las versiones ya instaladas.
-- Solo aplica a clientes: postgres y service_role conservan la fecha que manden (seed, mantenimiento).

-- security invoker a propósito: current_user es el rol de quien escribe.
create function private.set_server_created_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.created_at := now();
    else
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

create function private.set_server_last_message_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.last_message_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.set_server_created_at(), private.set_server_last_message_at()
  from public, anon, authenticated;

create trigger server_created_at before insert or update of created_at on public.posts
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.comments
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.messages
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.map_locations
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.reports
  for each row execute function private.set_server_created_at();
create trigger server_last_message_at before insert or update of last_message, last_message_at on public.chat_sessions
  for each row execute function private.set_server_last_message_at();
