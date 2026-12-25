-- Dar y quitar «me gusta» (o mandar y cancelar una solicitud de amistad) creaba un aviso y un push cada vez, así que
-- alguien podía llenar de notificaciones el teléfono de otra persona. Ahora el mismo aviso, de la misma persona y sobre lo
-- mismo, sale una sola vez cada 24 horas, aunque ya se haya leído.
-- Solo los tipos que se pueden deshacer y repetir. Mensajes, comentarios y raites siempre avisan: cada uno es algo nuevo.
-- La acción se guarda igual y la solicitud sigue saliendo en «Solicitudes de amistad»; solo se omite el aviso repetido.
-- Es before insert, como notifications_skip_blocked: al descartar la fila tampoco corre el trigger que encola el push.
create function private.skip_repeated_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.notifications n
     where n.user_id = new.user_id
       and n.created_at > now() - interval '24 hours'
       and n.from_user_id = new.from_user_id
       and n.type = new.type
       and n.content_id is not distinct from new.content_id
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function private.skip_repeated_notification() from public, anon, authenticated;

create trigger notifications_skip_repeated
  before insert on public.notifications
  for each row
  when (new.type in ('post_like', 'forum_answer_like', 'friend_request', 'friend_accepted'))
  execute function private.skip_repeated_notification();
