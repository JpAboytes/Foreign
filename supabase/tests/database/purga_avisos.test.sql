-- Purga de push enviados y del historial de pg_cron (20261226000045_purga_avisos_enviados.sql).
-- Cómo correrlas: ver supabase/tests/README.md

begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'purga-a@test.invalid', jsonb_build_object('name', 'Ana', 'terms_version', '2026-10'), now(), now());

insert into public.notifications (user_id, from_user_id, type, content_id, content_text, created_at)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'raite_cancelled', 'x', 'Viejo', now() - interval '30 days');
delete from public.push_queue where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

insert into public.push_queue (user_id, title, status, created_at)
select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', title, status, now() - age::interval
  from (values
    ('enviado viejo', 'sent', '8 days'), ('fallido viejo', 'failed', '8 days'), ('pendiente viejo', 'pending', '8 days'),
    ('enviado reciente', 'sent', '6 days'), ('pendiente nuevo', 'pending', '0 days')
  ) as p(title, status, age);

insert into cron.job_run_details (jobid, runid, status, start_time, end_time)
values (-1, -1, 'succeeded', now() - interval '8 days', now() - interval '8 days'),
       (-1, -2, 'running', now() - interval '8 days', null),
       (-1, -3, 'succeeded', now() - interval '6 days', now() - interval '6 days'),
       (-1, -4, 'running', now(), null);

select lives_ok('select private.purge_delivery_logs()', 'la purga corre');

select is(
  (select string_agg(title, ', ' order by title) from public.push_queue where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'enviado reciente, pendiente nuevo',
  'se borran los push de más de 7 días, en cualquier estado, y se quedan los demás');
select is((select count(*)::int from public.notifications where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'el aviso dentro de la app no se borra, aunque sea viejo');
select is((select array_agg(runid order by runid) from cron.job_run_details where jobid = -1), array[-4, -3]::bigint[],
  'del historial de pg_cron se quedan solo los últimos 7 días, también el de corridas sin terminar');

select is((select schedule || ' ' || command from cron.job where jobname = 'purge-delivery-logs' and active),
  '0 10 * * * select private.purge_delivery_logs()', 'está programada una vez al día');

select ok(not has_function_privilege('anon', 'private.purge_delivery_logs()', 'execute'), 'anon no puede ejecutarla');
select ok(not has_function_privilege('authenticated', 'private.purge_delivery_logs()', 'execute'), 'authenticated no puede ejecutarla');
set local role authenticated;
select throws_ok('select private.purge_delivery_logs()', '42501', null, 'una persona con sesión recibe un error de permisos');
reset role;

select * from finish();
rollback;
