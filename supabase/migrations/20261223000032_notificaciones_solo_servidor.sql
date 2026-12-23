-- Seguridad: solo la base de datos crea notificaciones.
--
-- La política "notifications_insert_sender" (20261020000003) venía de cuando la app creaba los avisos a mano. Solo
-- revisaba from_user_id = auth.uid(), así que cualquier cuenta podía mandarle a cualquier persona un aviso (y su push)
-- con el tipo y el texto que quisiera: un raite cancelado, un reporte, etc.
--
-- Hoy todos los avisos los crean funciones security definer (likes, comentarios, foro, amistad, chat, raites y
-- reportes), que no dependen de esta política ni del permiso de insert del cliente. Leer, marcar como leídas y
-- borrar las propias no cambia.
-- Un aviso nuevo debe salir de un trigger o función security definer, nunca de un insert de la app.

drop policy if exists "notifications_insert_sender" on public.notifications;
revoke insert on public.notifications from public, anon, authenticated;
