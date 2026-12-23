-- Tres correcciones a los avisos. No cambia tablas, políticas ni permisos de los clientes.

-- ---------------------------------------------------------------------------
-- 1) Entre dos personas con bloqueo no hay avisos ni push
-- ---------------------------------------------------------------------------
-- Va en notifications y no en cada función que avisa, para cubrir también las que se agreguen después. La acción (like,
-- comentario, solicitud) sí se guarda: un error le diría a la otra persona que la bloquearon. Es before insert: al
-- descartar la fila tampoco corre el trigger que encola el push.
-- Excepciones: los reportes siempre llegan a los administradores, y los avisos del sistema (from_user_id = user_id,
-- ver private.notify_raite) no vienen de nadie.
create function private.skip_blocked_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type <> 'report_created' and exists (
    select 1 from public.blocks b
     where (b.blocker_id = new.user_id and b.blocked_id = new.from_user_id)
        or (b.blocker_id = new.from_user_id and b.blocked_id = new.user_id)
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function private.skip_blocked_notification() from public, anon, authenticated;

create trigger notifications_skip_blocked
  before insert on public.notifications
  for each row execute function private.skip_blocked_notification();

-- ---------------------------------------------------------------------------
-- 2) Una solicitud de raite avisa una sola vez a cada amigo
-- ---------------------------------------------------------------------------
-- recipients acepta ids repetidos y antes salía un aviso por cada repetición. Igual que en 20261028000011, más distinct.
create or replace function public.notify_raite_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_name text;
begin
  if tg_op = 'INSERT' then
    select name into requester_name from public.profiles where id = new.requester_id;
    insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
    select distinct r.id, new.requester_id, 'raite_request', new.requester_id::text,
           coalesce(nullif(requester_name, ''), 'Un amigo') || ' necesita un raite. ¡Toca aquí para responder!'
      from unnest(new.recipients) as r(id)
     where r.id <> new.requester_id;
  elsif old.status = 'pending' and new.status = 'accepted' and new.accepted_by is not null then
    insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
    values (new.requester_id, new.accepted_by, 'raite_accepted', new.requester_id::text, 'Aceptó tu solicitud de raite');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) El push dice quién lo provocó y qué hizo
-- ---------------------------------------------------------------------------
-- Antes todos decían «Nueva notificación» y el texto tal cual, así que un comentario con «Tu viaje fue cancelado» parecía
-- un aviso de la app. El título lleva el nombre, y la frase del cuerpo evita que baste con ponerse «Foreign» de nombre.
-- Los avisos del sistema y los reportes (que no revelan a quien reporta) conservan el título general.
create or replace function public.enqueue_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := coalesce(new.content_text, '');
begin
  insert into public.push_queue (user_id, title, body, data)
  values (
    new.user_id,
    case when new.from_user_id = new.user_id or new.type = 'report_created' then 'Nueva notificación'
         else private.display_name(new.from_user_id) end,
    case new.type
      when 'chat_message' then 'Te escribió: ' || v_text
      when 'post_like' then 'Le gustó tu publicación'
      when 'post_comment' then 'Comentó tu publicación: ' || v_text
      when 'forum_question_comment' then 'Respondió tu pregunta: ' || v_text
      when 'forum_answer_like' then 'Le gustó tu respuesta'
      when 'forum_answer_comment' then 'Comentó tu respuesta: ' || v_text
      when 'friend_request' then 'Te mandó una solicitud de amistad'
      when 'friend_accepted' then 'Aceptó tu solicitud de amistad'
      else v_text
    end,
    jsonb_build_object(
      'notification_id', new.id,
      'type', new.type,
      'from_user_id', new.from_user_id,
      'content_id', new.content_id,
      'related_content_id', new.related_content_id
    )
  );
  return new;
end;
$$;
