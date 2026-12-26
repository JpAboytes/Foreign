-- Fechas del foro: las pone el servidor, igual que en 20261224000040_fechas_del_servidor.sql. Un cliente podía publicar una
-- pregunta con fecha de 2099 y quedarse hasta arriba de la lista de todos, o fechar respuestas y comentarios a su gusto.
-- Reutiliza private.set_server_created_at: corrige el valor sin dar error y no toca a postgres ni a service_role.

create trigger server_created_at before insert or update of created_at on public.forum_questions
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.forum_answers
  for each row execute function private.set_server_created_at();
create trigger server_created_at before insert or update of created_at on public.forum_answer_comments
  for each row execute function private.set_server_created_at();
