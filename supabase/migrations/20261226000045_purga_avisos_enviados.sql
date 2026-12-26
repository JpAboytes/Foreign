-- push_queue guardaba para siempre el texto de cada push, incluidos los mensajes de chat, y pg_cron una fila por cada
-- corrida (2 por minuto, 67 mil filas al 2026-12-25). Pasados 7 días ya no sirven: el aviso sigue en la app y un push
-- pendiente tan viejo ya no debe salir.
create function private.purge_delivery_logs()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_queue where created_at <= now() - interval '7 days';
  -- Una corrida que no terminó no tiene end_time.
  delete from cron.job_run_details where coalesce(end_time, start_time) <= now() - interval '7 days';
$$;
revoke all on function private.purge_delivery_logs() from public, anon, authenticated;

-- Diario a las 10:00 UTC (madrugada en México).
select cron.schedule('purge-delivery-logs', '0 10 * * *', 'select private.purge_delivery_logs()');
