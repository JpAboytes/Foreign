-- Correcciones a los avisos y límite al nombre de perfil que aparece en ellos. No cambia políticas ni permisos de los
-- clientes. Al aplicarla se recortan los nombres que pasen del límite (al final); ese recorte no se puede deshacer.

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
-- un aviso de la app. El título es siempre una frase fija, nunca texto de un usuario; el nombre va en el cuerpo y la
-- sección 4 limita su largo, así que no puede tapar la frase. Los reportes no dicen quién reporta.
create or replace function public.enqueue_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := left(regexp_replace(coalesce(new.content_text, ''), '[[:space:][:cntrl:]]+', ' ', 'g'), 200);
  v_name text := private.display_name(new.from_user_id);
begin
  insert into public.push_queue (user_id, title, body, data)
  values (
    new.user_id,
    case new.type
      when 'chat_message' then 'Nuevo mensaje'
      when 'post_like' then 'Me gusta en tu publicación'
      when 'post_comment' then 'Comentario en tu publicación'
      when 'forum_question_comment' then 'Respuesta a tu pregunta'
      when 'forum_answer_like' then 'Me gusta en tu respuesta'
      when 'forum_answer_comment' then 'Comentario en tu respuesta'
      when 'friend_request' then 'Solicitud de amistad'
      when 'friend_accepted' then 'Solicitud de amistad aceptada'
      when 'raite_request' then 'Solicitud de raite'
      when 'raite_accepted' then 'Solicitud de raite aceptada'
      when 'raite_seat_requested' then 'Solicitud de lugar en tu raite'
      when 'raite_seat_accepted' then 'Lugar aceptado'
      when 'raite_seat_rejected' then 'Lugar no disponible'
      else 'Nueva notificación'
    end,
    case
      -- Avisos del sistema y reportes: sin persona. Los de lugares ya traen el nombre en su texto.
      when new.from_user_id = new.user_id or new.type = 'report_created' or new.type like 'raite\_seat\_%' then v_text
      when new.type = 'raite_request' then v_name || ' necesita un raite'
      when new.type in ('post_like', 'forum_answer_like', 'friend_request', 'friend_accepted', 'raite_accepted') then v_name
      else v_name || ': ' || v_text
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

-- ---------------------------------------------------------------------------
-- 4) Nombre de perfil: máximo 60 caracteres y en una sola línea
-- ---------------------------------------------------------------------------
-- profiles.name no tenía límite y aparece en avisos y push: un nombre larguísimo o con saltos de línea podía tapar la
-- frase del aviso e imitar uno de la app. Se ajusta en vez de rechazar para que un alta con Google o Apple no falle.
-- El segundo rango son separadores de línea y controles de dirección de texto de Unicode.
create function private.clean_profile_name(p_name text)
returns text language sql immutable set search_path = ''
as $$
  select btrim(left(btrim(regexp_replace(p_name, '[[:space:][:cntrl:]\u2028-\u202E\u2066-\u2069]+', ' ', 'g')), 60))
$$;
create function private.set_clean_profile_name()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.name := private.clean_profile_name(new.name);
  return new;
end;
$$;
revoke all on function private.clean_profile_name(text), private.set_clean_profile_name() from public, anon, authenticated;

-- Los triggers corren por orden alfabético: «clean_name» va antes que «content_filter_check», que revisa el nombre final.
create trigger clean_name before insert or update of name on public.profiles
  for each row execute function private.set_clean_profile_name();

update public.profiles set name = private.clean_profile_name(name)
 where name is distinct from private.clean_profile_name(name);
