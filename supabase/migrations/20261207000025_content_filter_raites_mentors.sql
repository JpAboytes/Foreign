-- Filtro de contenido ofensivo en el servidor: raites y mentores (Apple 1.2 / Google UGC).
--
-- 20261205000023_content_filter_server.sql cubrió perfiles, posts, comentarios, foro, chat y mapa, pero
-- quedaron fuera dos tablas con texto libre que se muestra a otros usuarios:
-- * public.raites: origin, destination y notes los escribe el conductor y los ven todos los estudiantes.
-- * public.mentors: bio y topics (text[]) se muestran en el directorio de mentores.
-- Sin el trigger, quien llame a la API REST con su token se salta el filtro del cliente.
--
-- Reutiliza private.reject_objectionable_content() sin cambios (mismo mensaje es-MX, SQLSTATE P0001, HINT
-- 'objectionable_content'). En UPDATE solo se revisa la columna si su valor cambió. topics es text[]: la
-- función revisa cada elemento. Se usa create or replace trigger para que la migración sea idempotente.

-- raites: origin, destination, notes
create or replace trigger content_filter_check
  before insert or update of origin, destination, notes on public.raites
  for each row execute function private.reject_objectionable_content('origin', 'destination', 'notes');

-- mentors: bio, topics
create or replace trigger content_filter_check
  before insert or update of bio, topics on public.mentors
  for each row execute function private.reject_objectionable_content('bio', 'topics');
