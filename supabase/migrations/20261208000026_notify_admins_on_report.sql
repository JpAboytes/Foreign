-- Apple 1.2: el equipo debe actuar sobre los reportes en 24 h. Cada reporte nuevo avisa a todos los
-- administradores (public.user_roles, el mismo origen que is_admin()) con una notificación in-app;
-- el trigger notifications_enqueue_push (20261021000005) la convierte en push sin cambios.
--
-- Diseño:
-- * type = 'report_created'; content_id = id del reporte (la app lleva al admin a la cola de moderación).
-- * content_text solo menciona el TIPO de objetivo, nunca target_id ni el motivo del reporte.
-- * from_user_id es NOT NULL en notifications, así que se usa el reportero (solo lo lee el admin
--   destinatario, que ya puede leer reports.reporter_id por la política de la cola de moderación).
-- * No se avisa al reportero si es admin.
-- * notifications.type no tiene CHECK, no hay nada que ampliar. Sin tablas nuevas: RLS sin cambios.
-- security definer: el reportero no puede insertar notificaciones ajenas ni leer user_roles.

create or replace function public.notify_admins_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  objetivo text;
begin
  objetivo := case new.target_type
    when 'post' then 'una publicación'
    when 'comment' then 'un comentario'
    when 'forum_question' then 'una pregunta del foro'
    when 'forum_answer' then 'una respuesta del foro'
    when 'message' then 'un mensaje'
    when 'user' then 'un usuario'
    when 'map_location' then 'un lugar del mapa'
    when 'raite' then 'un raite'
    else 'contenido'
  end;

  insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
  select distinct ur.user_id, new.reporter_id, 'report_created', new.id::text,
         'Nuevo reporte de ' || objetivo || ' pendiente de revisión'
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.role = 'admin'
    and ur.user_id <> new.reporter_id;

  return new;
end;
$$;
revoke all on function public.notify_admins_on_report() from public, anon, authenticated;

create or replace trigger reports_notify_admins
  after insert on public.reports
  for each row execute function public.notify_admins_on_report();
