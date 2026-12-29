-- Eventos y planes (20261223000035).
--   a = organiza; b = amigo de A, mismo campus; c = mismo campus, sin amigos; d = otro campus, amigo de A;
--   e = mismo campus, amigo de C; f = mismo campus, sin declarar 18+; 1 = sin campus, amigo de A; 6 = admin de otro campus;
--   7 = cuenta anónima del mismo campus.
begin;
create extension if not exists pgtap with schema extensions;
select plan(156);

create function public.__uid(l text) returns uuid language sql immutable as
  $$select (repeat(l, 8) || '-0000-4000-8000-000000000035')::uuid$$;
create function public.__as(l text) returns void language sql as
  $$select set_config('request.jwt.claims', json_build_object('sub', public.__uid(l), 'role', 'authenticated', 'is_anonymous', l = '7')::text, true)$$;
create temp table planes (n text primary key, id uuid);
grant all on planes to public;
create function public.__p(p_n text) returns uuid language sql stable as $$select id from planes where n = p_n$$;
create function public.__publica(p_n text, p_vis text default 'campus', p_en interval default '2 days', p_cupo int default 5)
returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.publish_plan('Tacos ' || p_n, 'food', 'Tacos El Güero', now() + p_en, 'America/Tijuana', p_cupo, p_vis);
  if r ? 'id' then insert into planes values (p_n, (r ->> 'id')::uuid); end if;
  return r ->> 'status';
end $$;
create function public.__intenta(t text, c text, p text, s timestamptz, n int, tz text default 'America/Tijuana', v text default 'campus') returns text language sql as
  $$select public.publish_plan(t, c, p, s, tz, n, v) ->> 'status'$$;
create function public.__jala(p_n text, p_acepta boolean default false) returns text language sql as
  $$select public.join_plan(public.__p(p_n), p_acepta) ->> 'status'$$;
create function public.__edita(p_n text, p_place text default 'Tacos El Güero', p_en interval default '2 days', p_cupo int default 5)
returns text language sql as
  $$select public.update_plan(public.__p(p_n), 'Tacos ' || p_n, 'food', p_place, now() + p_en, 'America/Tijuana', p_cupo, 'campus') ->> 'status'$$;
create function public.__ve(p_n text) returns boolean language sql as $$select exists (select 1 from public.plans where id = public.__p(p_n))$$;
create function public.__escribe(p_n text, p_t text) returns void language sql as
  $$insert into public.plan_messages (plan_id, text) values (public.__p(p_n), p_t)$$;
-- Leen o escriben como postgres, sin RLS.
create function public.__avisos(l text, p_type text, p_n text) returns int language sql security definer as
  $$select count(*)::int from public.notifications where user_id = public.__uid(l) and type = p_type and content_id = public.__p(p_n)::text$$;
create function public.__van(p_n text) returns int language sql security definer as $$select attendee_count::int from public.plans where id = public.__p(p_n)$$;
create function public.__mueve(p_n text, p_en interval) returns void language sql security definer as
  $$update public.plans set starts_at = now() + p_en where id = public.__p(p_n)$$;

insert into public.universities (short_name, name) values ('UPX', 'Uni de prueba');
insert into public.campuses (id, university, short_name, campus, city, state, latitude, longitude) values
  (public.__uid('8'), 'Uni de prueba', 'UPX', 'Uno', 'X', 'X', 0, 0), (public.__uid('9'), 'Uni de prueba', 'UPX', 'Dos', 'X', 'X', 0, 0);
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select public.__uid(l), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'plan-' || l || '@test.invalid',
       jsonb_build_object('name', 'Persona ' || upper(l), 'campus_id', case when l in ('d', '6') then public.__uid('9') when l <> '1' then public.__uid('8') end),
       now(), now()
  from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '6', '7']) as l;
insert into public.user_roles (user_id, role) values (public.__uid('6'), 'admin');
insert into public.adult_confirmations (user_id) select public.__uid(l) from unnest(array['a', 'b', 'c', 'd', 'e', '1', '6', '7']) as l;
insert into public.friendships (requester_id, addressee_id, status) values
  (public.__uid('a'), public.__uid('b'), 'accepted'), (public.__uid('d'), public.__uid('a'), 'accepted'),
  (public.__uid('a'), public.__uid('1'), 'accepted'), (public.__uid('c'), public.__uid('e'), 'accepted'),
  (public.__uid('a'), public.__uid('e'), 'pending');

select ok((select bool_and(relrowsecurity) from pg_class where oid in
  ('public.plans'::regclass, 'public.plan_attendees'::regclass, 'public.plan_messages'::regclass)), 'RLS activo en las tres tablas');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'plan_messages'), 'los mensajes salen en tiempo real');
select is((select count(*)::int from cron.job where jobname = 'plan-reminders'), 1, 'el recordatorio está programado');

-- Publicar: criterios 3, 4 y 15
set local role authenticated;
select public.__as('f');
select is(public.__publica('x'), 'adult_required', 'sin declarar 18+ no se publica');
select public.__as('7');
select throws_ok($$select public.__publica('x')$$, '42501', null, 'una cuenta anónima no publica');
select public.__as('1');
select is(public.__publica('x'), 'campus_required', 'sin campus no se publica al campus');
select is(public.__publica('sin campus', 'friends'), 'ok', 'pero sí para amigos');
select public.__as('a');
select is(public.__intenta('  ', 'food', 'L', now() + '1 day', 5), 'invalid_title', 'sin título');
select is(public.__intenta(null, 'food', 'L', now() + '1 day', 5), 'invalid_title', 'título nulo');
select is(public.__intenta(repeat('x', 81), 'food', 'L', now() + '1 day', 5), 'invalid_title', 'título muy largo');
select is(public.__intenta('T', 'food', chr(12644), now() + '1 day', 5), 'invalid_place', 'lugar que no se ve');
select is(public.__intenta('T', 'boda', 'L', now() + '1 day', 5), 'invalid_category', 'categoría que no existe');
select is(public.__intenta('T', 'food', 'L', null, 5), 'past_time', 'sin hora');
select is(public.__intenta('T', 'food', 'L', now(), 5), 'past_time', 'hora pasada');
select is(public.__intenta('T', 'food', 'L', now() + '15 days', 5), 'too_far', 'a 15 días');
select is(public.__intenta('T', 'food', 'L', 'infinity', 5), 'too_far', 'fecha infinita');
select is(public.__intenta('T', 'food', 'L', now() + '1 day', 1), 'invalid_capacity', 'cupo de 1');
select is(public.__intenta('T', 'food', 'L', now() + '1 day', 31), 'invalid_capacity', 'cupo de 31');
select is(public.__intenta('T', 'food', 'L', now() + '1 day', 5, 'Factory'), 'invalid_timezone', 'zona horaria inválida');
select is(public.__intenta('T', 'food', 'L', now() + '1 day', 5, 'America/Tijuana', 'todos'), 'invalid_visibility', 'visibilidad inválida');
select throws_ok($$select public.__intenta('pendejo', 'food', 'L', now() + interval '1 day', 5)$$, 'P0001', null, 'aplica el filtro de contenido');
select throws_ok($$insert into public.plans (organizer_id, title) values (public.__uid('a'), 'T')$$, '42501', null, 'no se publica escribiendo la tabla');
select is(public.publish_plan('Ultimo', 'other', 'L', (((now() at time zone 'America/Tijuana')::date + 14) + time '23:45') at time zone 'America/Tijuana', 'America/Tijuana', 30, 'friends') ->> 'status',
  'ok', 'el día 14 se puede a cualquier hora');
select is(public.__publica('campus'), 'ok', 'publica al campus');
select is(public.__publica('amigos', 'friends'), 'ok', 'publica para amigos');
select is(public.__publica('x'), 'too_many_active', 'el cuarto activo no');
select is(public.__avisos('b', 'plan_created', 'campus') + public.__avisos('b', 'plan_created', 'amigos'), 2, 'a su amigo del campus le avisa de los dos');
select is(public.__avisos('d', 'plan_created', 'campus') + public.__avisos('1', 'plan_created', 'campus') + public.__avisos('c', 'plan_created', 'campus')
  + public.__avisos('e', 'plan_created', 'amigos'), 0, 'no avisa a quien no puede verlo ni a quien no es su amigo');
select is(public.__avisos('d', 'plan_created', 'amigos'), 1, 'el amigo de otro campus sí recibe el de amigos');

-- Quién ve: criterios 1 y 2
select public.__as('c');
select ok(public.__ve('campus') and not public.__ve('amigos'), 'sin amigos ve los del campus, no los de «Solo amigos»');
select public.__as('d');
select ok(not public.__ve('campus') and public.__ve('amigos'), 'otro campus no ve el plan del campus; el amigo ve el de amigos');
select is(public.__jala('campus'), 'not_found', 'ni puede confirmar');
select public.__as('1');
select ok(not public.__ve('campus') and public.__ve('amigos'), 'sin campus solo ve los de sus amigos');
select public.__as('7');
select is((select count(*)::int from public.plans where id in (select id from planes)), 0, 'una cuenta anónima no ve planes');
select public.__as('6');
select is((select count(*)::int from public.plans where id in (select id from planes)), 0, 'el admin tampoco, sin un reporte');
reset role;
set local role anon;
select throws_ok($$select * from public.plans$$, '42501', null, 'sin sesión no se leen planes');
select throws_ok($$select public.join_plan(gen_random_uuid())$$, '42501', null, 'sin sesión no se confirma');
reset role;
set local role authenticated;

-- Confirmar: criterios 5, 6, 11 y 15
select public.__as('f');
select is(public.__jala('campus'), 'adult_required', 'sin declarar 18+ no se confirma');
select public.__as('c');
select is(public.__jala('amigos'), 'not_found', 'no se confirma un plan de amigos que no te toca');
select is(public.__jala('campus'), 'ok', 'C confirma');
select is(public.__jala('campus'), 'already_going', 'no dos veces');
select is(public.__van('campus'), 2, 'van dos');
select is(public.__avisos('a', 'plan_joined', 'campus'), 1, 'le avisa a quien organiza');
select throws_ok($$insert into public.plan_attendees (plan_id, user_id) values (public.__p('amigos'), public.__uid('c'))$$, '42501', null, 'no se confirma escribiendo la tabla');
select throws_ok($$select last_read_at from public.plan_attendees$$, '42501', null, 'nadie lee hasta dónde leyó otro');
select is(public.leave_plan(public.__p('campus')) ->> 'status', 'ok', 'C se sale');
select is(public.__jala('campus'), 'ok', 'y puede volver');
select is(public.__avisos('a', 'plan_joined', 'campus'), 1, 'sin repetir el aviso');
select lives_ok($$select public.__escribe('campus', 'hola')$$, 'C escribe en el chat');
select throws_ok($$select public.__escribe('campus', 'pendejo')$$, 'P0001', null, 'el filtro también aplica en el chat');
select throws_ok($$insert into public.plan_messages (plan_id, sender_id, text) values (public.__p('campus'), public.__uid('a'), 'x')$$, '42501', null, 'nadie escribe a nombre de otro');
select public.__as('e');
select is((select array_agg(user_id) from public.plan_attendees where plan_id = public.__p('campus')), array[public.__uid('c')], 'sin confirmar solo ves a tus amigos');
select is((select attendee_count::int from public.plans where id = public.__p('campus')), 2, 'y cuántos van');
select is((select count(*)::int from public.plan_messages), 0, 'pero no el chat');
select throws_ok($$select public.__escribe('campus', 'x')$$, '42501', null, 'ni puedes escribir');
select public.__as('b');
select is((select array_agg(user_id) from public.plan_attendees where plan_id = public.__p('campus')), array[public.__uid('a')], 'B solo ve a A, que es su amigo');
select is(public.__jala('campus'), 'ok', 'B confirma');
select is((select count(*)::int from public.plan_attendees where plan_id = public.__p('campus')), 3, 'ya confirmado ve la lista completa');
select is((select count(*)::int from public.plan_messages), 1, 'y lo escrito antes');
select is((select unread from public.my_plan_chats() where plan_id = public.__p('campus')), 0, 'lo anterior no cuenta como no leído');

-- Editar: criterio 11 y cupo
select is(public.__edita('campus'), 'not_found', 'solo edita quien organiza');
select public.__as('a');
select is(public.__edita('campus', p_cupo => 2), 'capacity_too_low', 'el cupo no baja de los que van');
select is(public.__edita('campus', p_en => '-1 hour'), 'past_time', 'la hora nueva se revisa');
select is(public.__edita('campus', p_cupo => 3), 'ok', 'baja el cupo a 3');
select is(public.__avisos('b', 'plan_updated', 'campus'), 0, 'cambiar el cupo no avisa');
select is(public.__edita('campus', 'Otro lugar', '3 days', 3), 'ok', 'cambia hora y lugar');
select is(public.__avisos('b', 'plan_updated', 'campus') + public.__avisos('c', 'plan_updated', 'campus'), 2, 'avisa a cada confirmado');
select is(public.__avisos('a', 'plan_updated', 'campus'), 0, 'no a sí mismo');
select public.__as('e');
select is(public.__jala('campus'), 'full', 'lleno');

-- Avisos del chat: criterio 13
select public.__as('c');
select public.__escribe('campus', 'm' || i) from generate_series(1, 10) i;
select is(public.__avisos('b', 'plan_message', 'campus'), 1, 'diez mensajes, un aviso');
select is(public.__avisos('c', 'plan_message', 'campus'), 0, 'a quien escribe no');
select public.__as('b');
select is((select unread || ' ' || last_text || ' ' || last_sender_name from public.my_plan_chats() where plan_id = public.__p('campus')), '10 m10 Persona C', 'Mensajes trae no leídos y el último');
update public.notifications set read = true where user_id = public.__uid('b');
select public.__as('c');
select public.__escribe('campus', 'otro');
select is(public.__avisos('b', 'plan_message', 'campus'), 1, 'marcar el aviso sin abrir el chat no genera otro');
select public.__as('b');
select public.mark_plan_chat_read(public.__p('campus'));
select is((select unread from public.my_plan_chats() where plan_id = public.__p('campus')), 0, 'al abrir el chat queda en cero');
select public.__as('c');
select public.__escribe('campus', 'nuevo');
select is(public.__avisos('b', 'plan_message', 'campus'), 2, 'después de abrirlo sí avisa otra vez');
reset role;
select is((select distinct title || ' | ' || body from public.push_queue where user_id = public.__uid('b') and data ->> 'type' = 'plan_message'),
  'Mensajes en tu plan | Hay mensajes nuevos en Tacos campus', 'el push lleva título fijo');
select is((select title || ' | ' || body from public.push_queue where user_id = public.__uid('b') and data ->> 'type' = 'plan_created' and data ->> 'content_id' = public.__p('campus')::text),
  'Plan nuevo | Persona A armó un plan: Tacos campus', 'y el nombre una sola vez');
set local role authenticated;

-- Sacar: criterio 8
select public.__as('b');
select is(public.remove_attendee(public.__p('campus'), public.__uid('c')) ->> 'status', 'not_found', 'solo saca quien organiza');
select public.__as('a');
select is(public.leave_plan(public.__p('campus')) ->> 'status', 'organizer', 'quien organiza no se sale');
select is(public.remove_attendee(public.__p('campus'), public.__uid('a')) ->> 'status', 'not_going', 'ni se saca');
select is(public.remove_attendee(public.__p('campus'), public.__uid('c')) ->> 'status', 'ok', 'saca a C');
select public.__as('c');
select is((select count(*)::int from public.plan_messages), 0, 'C ya no lee el chat');
select throws_ok($$select public.__escribe('campus', 'x')$$, '42501', null, 'ni escribe');
select is((select count(*)::int from public.my_plan_chats() where plan_id = public.__p('campus')), 0, 'ni le sale en Mensajes');
select is(public.__jala('campus'), 'removed', 'ni vuelve a entrar');
select is(public.leave_plan(public.__p('campus')) ->> 'status', 'not_going', 'salirse no borra la expulsión');
select is(public.__jala('campus'), 'removed', 'sigue fuera');
select is(public.__van('campus'), 2, 'el lugar queda libre');

-- Bloqueo entre asistentes: criterio 10
select public.__as('e');
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('e'), public.__uid('b'));
select is(public.__jala('campus'), 'blocked_attendee', 'a quien bloqueó se le avisa');
select is(public.__jala('campus', true), 'ok', 'y puede ir de todos modos');
select public.__escribe('campus', 'soy E');
select is((select count(*)::int from public.plan_attendees where plan_id = public.__p('campus')), 2, 'E no ve a B');
select public.__as('b');
select is((select count(*)::int from public.plan_attendees where plan_id = public.__p('campus')), 2, 'B no ve a E');
select is((select count(*)::int from public.plan_messages where text = 'soy E'), 0, 'ni sus mensajes');
select ok((select last_text <> 'soy E' from public.my_plan_chats() where plan_id = public.__p('campus')), 'ni en Mensajes');
select is(public.__avisos('b', 'plan_message', 'campus'), 2, 'ni recibe aviso');
select public.__as('a');
select is((select count(*)::int from public.plan_attendees where plan_id = public.__p('campus') and status = 'going'), 3, 'A los ve a los dos');
select is(public.remove_attendee(public.__p('campus'), public.__uid('e')) ->> 'status', 'ok', 'saca a E para liberar el lugar');

-- Al bloqueado no se le dice nada
select public.__as('b');
select public.leave_plan(public.__p('campus'));
reset role;
update public.plan_attendees set status = 'going' where plan_id = public.__p('campus') and user_id = public.__uid('e');
set local role authenticated;
select public.__as('b');
select is(public.__jala('campus'), 'ok', 'B entra sin aviso aunque va quien lo bloqueó');

-- Bloqueo con quien organiza
select public.__as('b');
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('b'), public.__uid('a'));
select ok(not public.__ve('campus'), 'al bloquear a quien organiza el plan desaparece');
select is((select count(*)::int from public.plan_messages), 0, 'y su chat');
select is(public.__jala('campus'), 'not_found', 'y no puede volver');
select is(public.__van('campus'), 2, 'su lugar queda libre');
select public.__as('a');
insert into public.blocks (blocker_id, blocked_id) values (public.__uid('a'), public.__uid('e'));
select public.__as('e');
select ok(not public.__ve('campus'), 'también si bloquea quien organiza');

-- Reportes: criterio 14
select public.__as('d');
select is(public.__jala('amigos'), 'ok', 'D confirma el de amigos');
select public.__escribe('amigos', 'reportable');
select public.__escribe('amigos', 'normal');
insert into public.reports (reporter_id, target_type, target_id, reason)
  select public.__uid('d'), 'plan_message', id::text, 'prueba' from public.plan_messages where text = 'reportable';
select public.__as('6');
select is((select array_agg(text) from public.plan_messages), array['reportable'], 'el admin solo lee el mensaje reportado');
select ok(public.__ve('amigos') and not public.__ve('campus'), 'y el plan donde se escribió');
select is((select count(*)::int from public.notifications where user_id = public.__uid('6') and type = 'report_created' and content_text like '%un mensaje de un plan%'), 1, 'y recibe el aviso');
delete from public.plan_messages where text = 'reportable';
select is((select count(*)::int from public.plan_messages), 0, 'lo puede borrar');
update public.reports set status = 'reviewed' where target_type = 'plan_message';
select ok(not public.__ve('amigos'), 'al cerrar el reporte deja de verlo');
select public.__as('a');
delete from public.plans where id = public.__p('amigos');
select ok(public.__ve('amigos'), 'quien organiza cancela, no borra');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('a'), 'raite', 'x', 'tipo anterior');
select pass('los tipos anteriores siguen');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('a'), 'otro', 'x', 'x')$$, '23514', null, 'un tipo desconocido no');

-- Un admin borra un plan reportado y se avisa a quien iba
select public.__as('e');
select is(public.__publica('malo'), 'ok', 'E publica');
select public.__as('c');
select is(public.__jala('malo'), 'ok', 'C confirma');
insert into public.reports (reporter_id, target_type, target_id, reason) values (public.__uid('c'), 'plan', public.__p('malo')::text, 'prueba');
select public.__as('6');
select is((select title from public.plans where id = public.__p('malo')), 'Tacos malo', 'el admin lee el plan reportado');
select is((select count(*)::int from public.plan_attendees where plan_id = public.__p('malo')), 0, 'pero no quién va');
delete from public.plans where id = public.__p('malo');
select is(public.__avisos('c', 'plan_cancelled', 'malo'), 1, 'al borrarlo se avisa a quien iba');
select public.__as('a');

-- Chat cerrado: criterio 9
select public.__mueve('amigos', '-23 hours 59 minutes');
select lives_ok($$select public.__escribe('amigos', 'todavía')$$, 'antes de 24 horas se escribe');
select public.__mueve('amigos', '-24 hours');
select throws_ok($$select public.__escribe('amigos', 'x')$$, '42501', null, 'a las 24 horas ya no');
select ok((select count(*) > 0 from public.plan_messages where plan_id = public.__p('amigos')), 'pero se lee');
select is((select count(*)::int from public.my_plan_chats() where plan_id = public.__p('amigos')), 0, 'y sale de Mensajes');
select is(public.cancel_plan(public.__p('amigos')) ->> 'status', 'started', 'uno que ya pasó no se cancela');
select is(public.__edita('amigos'), 'started', 'ni se edita');
select public.__as('1');
select ok(not public.__ve('amigos'), 'quien no fue ya no lo ve');
select is(public.__jala('amigos'), 'started', 'ni confirma');
select public.__as('d');
select ok(public.__ve('amigos'), 'quien fue sí');

-- Recordatorio: criterio 12
reset role;
select public.__mueve('campus', '61 minutes'); select private.send_plan_reminders();
select is(public.__avisos('a', 'plan_reminder', 'campus'), 0, 'a 61 minutos todavía no');
select public.__mueve('campus', '59 minutes'); select private.send_plan_reminders();
select is(public.__avisos('a', 'plan_reminder', 'campus'), 0, 'fijado con menos de una hora no hay recordatorio');
update public.plans set time_set_at = now() - interval '1 day' where id = public.__p('campus');
select private.send_plan_reminders(); select private.send_plan_reminders();
select is(public.__avisos('a', 'plan_reminder', 'campus'), 1, 'llega una sola vez');
update public.plans set reminded_at = null, starts_at = now() + interval '55 minutes' where id = public.__p('campus');
select private.send_plan_reminders();
select is(public.__avisos('a', 'plan_reminder', 'campus'), 1, 'a 55 minutos ya no');
select public.__mueve('campus', '2 days');

-- Cancelar y borrar: criterios 11 y 16
set local role authenticated;
select public.__as('c');
select is(public.__publica('de C'), 'ok', 'C publica');
select is(public.__publica('de C 2'), 'ok', 'C publica otro');
select public.__as('a');
select is(public.__jala('de C'), 'ok', 'A confirma');
select is(public.__jala('de C 2'), 'ok', 'A confirma el otro');
select public.__escribe('de C', 'hola');
select is(public.cancel_plan(public.__p('de C')) ->> 'status', 'not_found', 'solo cancela quien organiza');
select public.__as('c');
select is(public.cancel_plan(public.__p('de C')) ->> 'status', 'ok', 'C cancela');
select is(public.cancel_plan(public.__p('de C')) ->> 'status', 'cancelled', 'una sola vez');
select is(public.__avisos('a', 'plan_cancelled', 'de C'), 1, 'avisa a los confirmados');
select public.__as('a');
select is((select status from public.plans where id = public.__p('de C')), 'cancelled', 'quien iba lo ve cancelado');
select public.__as('e');
select ok(not public.__ve('de C'), 'los demás ya no lo ven');
select public.__as('a');
select is((select count(*)::int from public.my_plan_chats() where plan_id = public.__p('de C')), 0, 'el chat de un plan cancelado sale de Mensajes');

-- Aviso perdido, tope de avisos y texto que se invierte
select public.__escribe('de C 2', 'uno');
select public.__as('c');
select is(public.__avisos('c', 'plan_message', 'de C 2'), 1, 'C tiene un aviso');
delete from public.notifications where user_id = public.__uid('c') and type = 'plan_message';
select public.__as('a');
select public.__escribe('de C 2', 'dos');
select is(public.__avisos('c', 'plan_message', 'de C 2'), 1, 'si se borró, el siguiente mensaje vuelve a avisar');
select public.__as('1');
select public.cancel_plan((public.publish_plan('Bucle', 'food', 'L', now() + interval '1 day', 'America/Tijuana', 5, 'friends') ->> 'id')::uuid) from generate_series(1, 5);
select is((select count(*)::int from public.plans where organizer_id = public.__uid('1') and title = 'Bucle'), 5, 'publicar y cancelar en bucle se puede');
select is(public.publish_plan('ab' || chr(8238) || 'cd', 'food', 'L', now() + interval '1 day', 'America/Tijuana', 5, 'friends', 'x' || chr(8238) || 'y') ->> 'status', 'ok', 'acepta el título');
select is((select title || '|' || details from public.plans where organizer_id = public.__uid('1') and title like 'ab%'), 'ab cd|xy', 'sin el control que invierte el texto');
reset role;
select is((select count(*)::int from public.notifications where user_id = public.__uid('a') and from_user_id = public.__uid('1') and type = 'plan_created'), 3, 'pero cada amigo recibe máximo 3 avisos al día');
delete from auth.users where id = public.__uid('c');
select is((select count(*)::int from public.plans where organizer_id = public.__uid('c')), 0, 'borrar la cuenta borra sus planes');
select is(public.__avisos('a', 'plan_cancelled', 'de C 2'), 1, 'y avisa a quien iba al que seguía activo');
select is(public.__avisos('a', 'plan_cancelled', 'de C'), 1, 'no repite el ya cancelado');
delete from auth.users where id = public.__uid('d');
select is((select count(*)::int from public.plan_messages where sender_id = public.__uid('d')) + (select count(*)::int from public.plan_attendees where user_id = public.__uid('d')), 0, 'borra sus confirmaciones y mensajes');
select is(public.__van('amigos'), 1, 'y corrige cuántos van');
select is((select count(*)::int from public.plans p where attendee_count <> (select count(*) from public.plan_attendees a where a.plan_id = p.id and a.status = 'going')), 0, 'los contadores cuadran');

-- Id creado en el teléfono (reintentos)
set local role authenticated;
select public.__as('a');
select lives_ok($$insert into public.plan_messages (id, plan_id, text) values (public.__uid('2'), public.__p('campus'), 'con id')$$,
  'quien va escribe con un id propio');
select throws_ok($$insert into public.plan_messages (id, plan_id, text) values (public.__uid('2'), public.__p('campus'), 'con id')$$,
  '23505', null, 'repetir el id no manda dos veces');
select throws_ok($$update public.plan_messages set id = public.__uid('3') where id = public.__uid('2')$$, '42501', null,
  'el id no se cambia');
reset role;

select * from finish();
rollback;
