-- La vista previa del chat la escribe el servidor. La app insertaba el mensaje y después actualizaba
-- chat_sessions.last_message, así que un participante podía poner en la bandeja del otro un texto que nadie
-- escribió y subir la conversación, incluso estando bloqueado (la RLS de messages no cubre ese UPDATE).
-- Ahora la copia el servidor desde el mensaje. El UPDATE de las versiones ya instaladas no da error, pero se ignora.
-- No cambia la vista previa al crear la sesión: solo se puede entre personas sin bloqueo y en su propio chat nuevo.

-- Antes de 20261224000040 la fecha venía del reloj del teléfono. Una sesión fechada en el futuro se quedaría
-- con la vista previa congelada, porque ningún mensaje nuevo sería «posterior».
update public.chat_sessions set last_message_at = now() where last_message_at > now();

-- security definer: el cliente ya no puede escribir estas columnas. Solo corre como trigger de un mensaje
-- que ya pasó la RLS (participante y sin bloqueo) y el filtro de contenido.
create function private.set_chat_preview_from_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.chat_sessions
     set last_message = new.text, last_message_at = new.created_at
   where id = new.session_id
     and new.created_at >= last_message_at;
  return null;
end;
$$;
revoke all on function private.set_chat_preview_from_message() from public, anon, authenticated;

create trigger messages_chat_preview after insert on public.messages
  for each row execute function private.set_chat_preview_from_message();

-- Sigue siendo security invoker: distingue por current_user al cliente del trigger de arriba (que corre como
-- su dueño). content_filter_check corre antes (orden alfabético), así que no cambia lo que rechaza.
create or replace function private.set_server_last_message_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.last_message_at := now();
    else
      new.last_message := old.last_message;
      new.last_message_at := old.last_message_at;
    end if;
  end if;
  return new;
end;
$$;
