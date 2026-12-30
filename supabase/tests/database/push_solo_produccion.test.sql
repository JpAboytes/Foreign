-- supabase/seed.sql: una base local o de CI no llama a la Edge Function send-push de producción.
-- Solo local: en el proyecto remoto falla, porque ahí la URL sí es la de producción.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(2);

select is(
  (select decrypted_secret from vault.decrypted_secrets where name = 'send_push_url'),
  'http://127.0.0.1:9/send-push',
  'la URL de send-push no es la de producción'
);

-- pg_net manda la petición al confirmar la transacción; aquí se revierte y solo se revisa a dónde iría.
insert into public.push_queue (user_id, title, body)
values ('00000000-0000-4000-8000-0000000e2e01', 'Prueba', 'Prueba');
select public.dispatch_push_queue();
select is(
  (select count(*)::int from net.http_request_queue where url not like 'http://127.0.0.1:%'),
  0,
  'despachar la cola no llama a ningún servidor externo'
);

select * from finish();
rollback;
