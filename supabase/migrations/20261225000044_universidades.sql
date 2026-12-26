-- Alta y verificación de universidades (entrega 2: datos y permisos).
-- Spec: docs/specs/2026-12-25-universidades.md
--
-- Flujo: submit_university_request() guarda la solicitud. Si hace falta código, queda en 'awaiting_code' y la app
-- llama a la Edge Function send-university-code; confirm_university_verification() la pasa a 'in_review' y avisa a los
-- admins. Un admin la cierra con approve_university_request() o reject_university_request().
--
-- Compatibilidad con la app instalada: las siglas siguen como texto en las mismas columnas. Un dominio fuera de la
-- lista solo recibe código si esa cuenta tiene una solicitud con ese correo, y la app instalada no crea solicitudes:
-- para ella start_university_verification() y confirm_university_verification() responden lo mismo que antes.

-- ---------------------------------------------------------------------------
-- Textos
-- ---------------------------------------------------------------------------
-- Para comparar siglas y nombres: sin mayúsculas, acentos, espacios ni signos. «U.P.» y «up» son iguales.
create function private.university_key(p_text text)
returns text language sql immutable set search_path = ''
as $$ select regexp_replace(lower(normalize(p_text, NFD)), '[^a-z0-9]', '', 'g') $$;
-- Los índices únicos se evalúan con el rol que escribe (un admin desde el panel).
revoke all on function private.university_key(text) from public, anon;
grant execute on function private.university_key(text) to authenticated, service_role;

-- Una sola línea, sin rellenos invisibles ni controles de dirección (mismos rangos que publish_raite y los nombres).
create function private.clean_line(p_text text)
returns text language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(p_text, '[[:space:][:cntrl:]\u115F\u1160\u3164\uFFA0\u200B-\u200F\u2028-\u202E\u2066-\u2069]+', ' ', 'g'))
$$;

-- Correo normalizado, o null si no sirve. Sin «+»: ana+1@ y ana+2@ llegan al mismo buzón y verificarían varias cuentas.
create function private.clean_university_email(p_email text)
returns text language sql immutable set search_path = ''
as $$
  select e from (select lower(btrim(p_email)) as e) x
   where char_length(e) <= 254 and char_length(split_part(e, '@', 1)) <= 64
     and e ~ '^[a-z0-9_]+([.-]+[a-z0-9_]+)*@[a-z0-9-]+(\.[a-z0-9-]+)+$' and e not like '%..%'
$$;

-- ---------------------------------------------------------------------------
-- universities
-- ---------------------------------------------------------------------------
create table public.universities (
  -- Siglas: lo que guardan campuses, university_domains, university_verifications, raites y profiles.
  short_name text primary key check (char_length(short_name) between 1 and 100 and private.university_key(short_name) <> ''),
  name text not null check (char_length(name) between 1 and 200 and private.university_key(name) <> ''),
  created_at timestamptz not null default now()
);
create unique index universities_short_name_key_idx on public.universities (private.university_key(short_name));
create unique index universities_name_key_idx on public.universities (private.university_key(name));
alter table public.universities enable row level security;
create policy "universities_select" on public.universities for select to anon, authenticated using (true);
create policy "universities_insert_admin" on public.universities for insert to authenticated
  with check ((select private.is_admin()));
create policy "universities_update_admin" on public.universities for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "universities_delete_admin" on public.universities for delete to authenticated
  using ((select private.is_admin()));
revoke all on public.universities from anon, authenticated;
grant select on public.universities to anon;
grant select, insert, update, delete on public.universities to authenticated;
create trigger content_filter_check before insert or update of short_name, name on public.universities
  for each row execute function private.reject_objectionable_content('short_name', 'name');

insert into public.universities (short_name, name)
select distinct on (short_name) short_name, university from public.campuses order by short_name, created_at;
-- Siglas que solo existan en las otras tablas (hoy no hay ninguna).
insert into public.universities (short_name, name)
select u, u from (
  select university as u from public.university_domains
  union select university from public.university_verifications
  union select university from public.raites
) x
on conflict (short_name) do nothing;

alter table public.campuses add constraint campuses_short_name_fkey
  foreign key (short_name) references public.universities (short_name) on update cascade;
alter table public.university_domains add constraint university_domains_university_fkey
  foreign key (university) references public.universities (short_name) on update cascade;
alter table public.university_verifications add constraint university_verifications_university_fkey
  foreign key (university) references public.universities (short_name) on update cascade;
alter table public.raites add constraint raites_university_fkey
  foreign key (university) references public.universities (short_name) on update cascade;
create index university_domains_university_idx on public.university_domains (university);
create index university_verifications_university_idx on public.university_verifications (university);
create index raites_university_idx on public.raites (university);

-- campuses.university (el nombre completo, que lee la app instalada) siempre es una copia de universities.name.
create function private.set_campus_university()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.university := coalesce((select u.name from public.universities u where u.short_name = new.short_name), new.university);
  return new;
end;
$$;
create trigger campuses_set_university before insert or update of short_name, university on public.campuses
  for each row execute function private.set_campus_university();
create function private.sync_university_name()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.campuses set university = new.name where short_name = new.short_name;
  return null;
end;
$$;
create trigger universities_sync_name after update of name on public.universities
  for each row when (old.name is distinct from new.name) execute function private.sync_university_name();

-- ---------------------------------------------------------------------------
-- Dominios personales: nunca reciben código ni se pueden aprobar. Se edita con SQL, sin publicar la app.
-- ---------------------------------------------------------------------------
create table private.personal_email_domains (
  domain text primary key check (domain = lower(domain))
);
alter table private.personal_email_domains enable row level security;
revoke all on private.personal_email_domains from public, anon, authenticated;
insert into private.personal_email_domains (domain) values
  ('gmail.com'), ('googlemail.com'),
  ('outlook.com'), ('outlook.es'), ('outlook.com.mx'), ('hotmail.com'), ('hotmail.es'), ('hotmail.com.mx'), ('hotmail.com.ar'),
  ('hotmail.co.uk'), ('hotmail.fr'), ('live.com'), ('live.com.mx'), ('live.com.ar'), ('msn.com'), ('passport.com'),
  ('icloud.com'), ('me.com'), ('mac.com'), ('privaterelay.appleid.com'),
  ('yahoo.com'), ('yahoo.com.mx'), ('yahoo.es'), ('yahoo.com.ar'), ('yahoo.com.br'), ('yahoo.co.uk'), ('ymail.com'),
  ('rocketmail.com'), ('myyahoo.com'), ('aol.com'), ('aim.com'),
  ('proton.me'), ('protonmail.com'), ('pm.me'), ('tutanota.com'), ('tuta.io'), ('tuta.com'), ('zoho.com'), ('zohomail.com'),
  ('gmx.com'), ('gmx.net'), ('gmx.es'), ('mail.com'), ('email.com'), ('yandex.com'), ('yandex.ru'), ('mail.ru'),
  ('fastmail.com'), ('fastmail.fm'), ('hey.com'), ('duck.com'), ('hushmail.com'), ('inbox.com'), ('qq.com'), ('163.com'),
  ('prodigy.net.mx'), ('prodigy.net'), ('telmexmail.com'), ('infinitummail.com'), ('terra.com.mx'), ('terra.com'),
  ('live.mx'), ('live.cl'), ('outlook.cl'), ('outlook.fr'), ('outlook.com.ar'), ('hotmail.cl'), ('hotmail.it'), ('hotmail.de'),
  ('yahoo.fr'), ('yahoo.ca'), ('yahoo.it'), ('yahoo.de'), ('yahoo.com.co'), ('tutamail.com'), ('mailbox.org'),
  -- Desechables: cualquiera puede leer sus buzones.
  ('mailinator.com'), ('guerrillamail.com'), ('yopmail.com'), ('10minutemail.com'), ('temp-mail.org'), ('sharklasers.com'),
  ('comcast.net'), ('att.net'), ('sbcglobal.net'), ('verizon.net'), ('cox.net');

create function private.check_university_domain()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from private.personal_email_domains p where p.domain = new.domain) then
    raise exception 'Ese dominio es de correos personales' using errcode = '23514', hint = 'personal_domain';
  end if;
  return new;
end;
$$;
create trigger university_domains_not_personal before insert or update of domain on public.university_domains
  for each row execute function private.check_university_domain();

-- Pasar un dominio a otra universidad pasa también a quienes se verificaron con él.
create function private.sync_domain_university()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.university_verifications set university = new.university
   where split_part(email, '@', 2) = new.domain and university <> new.university;
  return null;
end;
$$;
create trigger university_domains_sync_university after update of university on public.university_domains
  for each row when (old.university is distinct from new.university) execute function private.sync_domain_university();

-- ---------------------------------------------------------------------------
-- Verificación vigente: menos de 12 meses y dominio aprobado
-- ---------------------------------------------------------------------------
-- Avisos de vencimiento ya mandados: 1 = el de 30 días, 2 = el de 7 días. Vuelve a 0 al renovar.
alter table public.university_verifications add column expiry_reminders smallint not null default 0;

create function private.current_university(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select v.university from public.university_verifications v
    join public.university_domains d on d.domain = split_part(v.email, '@', 2) and d.university = v.university
   where v.user_id = p_user_id and v.verified_at + interval '12 months' > now()
$$;

-- La usan raites_select, publish_raite y request_raite_seat: con esto lo vencido deja de dar acceso a raites nuevos.
-- Los propios y los que ya tienen lugar se siguen viendo, porque esa política no pregunta por la universidad.
create or replace function private.my_university()
returns text language sql stable security definer set search_path = ''
as $$ select private.current_university((select auth.uid())) $$;

-- Solo se lee mientras está vigente: así la app instalada vuelve a pedir el correo cuando vence. El detalle de una
-- vencida sale de my_university_verification().
drop policy "university_verifications_select_own" on public.university_verifications;
create policy "university_verifications_select_own" on public.university_verifications for select to authenticated
  using (user_id = (select auth.uid()) and university = (select private.my_university()));

-- status: none | verified | expiring (30 días o menos) | expired | domain_removed.
-- Salvo none, trae university, email, verified_at y expires_at.
create function public.my_university_verification()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_row public.university_verifications;
  v_expires timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_row from public.university_verifications where user_id = (select auth.uid());
  if not found then return jsonb_build_object('status', 'none'); end if;
  v_expires := v_row.verified_at + interval '12 months';
  return jsonb_build_object(
    'status', case
      when v_expires <= now() then 'expired'
      when private.my_university() is null then 'domain_removed'
      when v_expires <= now() + interval '30 days' then 'expiring'
      else 'verified' end,
    'university', v_row.university, 'email', v_row.email, 'verified_at', v_row.verified_at, 'expires_at', v_expires);
end;
$$;

-- Insignia: siglas de la universidad verificada de un perfil, o null. Nunca el correo, y null si hay un bloqueo.
create function public.get_university_badge(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select private.current_university(p_user_id)
   where (select auth.uid()) is not null and not private.is_blocked_pair((select auth.uid()), p_user_id)
$$;

-- ---------------------------------------------------------------------------
-- Solicitudes
-- ---------------------------------------------------------------------------
create table public.university_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  campus text not null,
  city text not null,
  state text not null,
  -- null: pidió sin correo institucional, o ya se borró el de una rechazada.
  email text,
  email_domain text generated always as (split_part(email, '@', 2)) stored,
  email_confirmed_at timestamptz,
  status text not null check (status in ('awaiting_code', 'in_review', 'approved', 'rejected')),
  -- Con qué universidad quedó al aprobarse.
  university text references public.universities (short_name) on update cascade on delete set null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint university_requests_review_check check (status <> 'in_review' or email is null or email_confirmed_at is not null)
);
create unique index university_requests_one_open_per_user_idx on public.university_requests (user_id)
  where status in ('awaiting_code', 'in_review');
-- Solo cuenta el correo confirmado: escribir el de otra persona no le impide a ella pedir su universidad.
create unique index university_requests_one_open_per_email_idx on public.university_requests (email) where status = 'in_review';
create index university_requests_user_id_idx on public.university_requests (user_id, created_at desc);
create index university_requests_email_domain_idx on public.university_requests (email_domain);
create index university_requests_university_idx on public.university_requests (university);
alter table public.university_requests enable row level security;
create policy "university_requests_select" on public.university_requests for select to authenticated
  using (user_id = (select auth.uid()) or (status <> 'awaiting_code' and (select private.is_admin())));
revoke all on public.university_requests from anon, authenticated;
grant select on public.university_requests to authenticated;
create trigger content_filter_check before insert on public.university_requests
  for each row execute function private.reject_objectionable_content('name', 'campus', 'city');

-- Todos son avisos del sistema (from_user_id = user_id): un bloqueo entre un admin y quien pide no los descarta.
create function private.notify_university(p_to uuid, p_type text, p_request_id uuid, p_text text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, from_user_id, type, content_id, content_text)
  select p_to, p_to, p_type, p_request_id::text, p_text where exists (select 1 from public.profiles where id = p_to);
$$;
create function private.notify_admins_university_request(p_request_id uuid)
returns void language sql security definer set search_path = ''
as $$
  select private.notify_university(ur.user_id, 'university_request', r.id, 'Solicitud por revisar: ' || r.name || ', ' || r.campus)
    from public.university_requests r cross join public.user_roles ur
   where r.id = p_request_id and ur.role = 'admin';
$$;

-- Un turno por dominio: quien confirma su correo mientras un admin resuelve no se queda fuera del grupo.
create function private.lock_university_domain(p_domain text)
returns void language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('university_domain:' || p_domain, 0)) $$;

-- Cuándo demostró esta cuenta de Foreign que ese correo es suyo, o null.
-- email_confirmed_at no basta: antes de activar la verificación de correo, Auth lo llenaba sin mandar nada, y la
-- identidad «email» también dice email_verified. Solo cuenta si salió un correo y se confirmó después, o si es el
-- correo con el que entra con Google o Apple.
create function private.account_email_proof(p_user_id uuid, p_email text)
returns timestamptz language sql stable security definer set search_path = ''
as $$
  select max(t) from (
    select u.email_confirmed_at as t from auth.users u
     where u.id = p_user_id and lower(u.email) = p_email and u.email_confirmed_at >= u.confirmation_sent_at
    union all
    select i.last_sign_in_at from auth.identities i join auth.users u on u.id = i.user_id
     where i.user_id = p_user_id and i.provider in ('google', 'apple') and lower(u.email) = p_email
       and lower(i.identity_data ->> 'email') = p_email and (i.identity_data ->> 'email_verified') = 'true'
  ) x
  where t + interval '12 months' > now()
$$;

-- status: code_required (con id: falta llamar a send-university-code con ese correo) | in_review (con id) |
--   already_open | campus_exists (con campus_id y university) | invalid_text | invalid_state | invalid_email | personal_email | email_taken
-- Volver a pedir antes de confirmar el código sustituye a la solicitud anterior.
-- email_taken solo se dice a quien ya demostró tener acceso a ese correo.
create function public.submit_university_request(p_name text, p_campus text, p_city text, p_state text, p_email text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := private.clean_line(p_name);
  v_campus text := private.clean_line(p_campus);
  v_city text := private.clean_line(p_city);
  v_email text;
  v_proof timestamptz;
  v_campus_id uuid;
  v_university text;
  v_id uuid;
begin
  if not private.is_registered() then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if coalesce(private.university_key(v_name), '') = '' or char_length(v_name) > 200
    or coalesce(private.university_key(v_campus), '') = '' or char_length(v_campus) > 100
    or coalesce(private.university_key(v_city), '') = '' or char_length(v_city) > 100 then
    return jsonb_build_object('status', 'invalid_text');
  end if;
  if p_state = 'Extranjero' or not coalesce(private.is_origin_state(p_state), false) then
    return jsonb_build_object('status', 'invalid_state');
  end if;
  if p_email is not null then
    v_email := private.clean_university_email(p_email);
    if v_email is null then return jsonb_build_object('status', 'invalid_email'); end if;
    if exists (select 1 from private.personal_email_domains where domain = split_part(v_email, '@', 2)) then
      return jsonb_build_object('status', 'personal_email');
    end if;
  end if;

  -- Se pide antes de mirar el dominio: si un admin lo está activando ahora mismo, se espera a que termine.
  if v_email is not null then
    perform private.lock_university_domain(split_part(v_email, '@', 2));
    -- Dominio ya aprobado y correo probado con la cuenta: queda verificada aunque además pida un campus. Si tiene una
    -- verificación vigente más nueva con otro correo, se queda esa.
    v_proof := private.account_email_proof(v_uid, v_email);
    if v_proof is not null and not exists (select 1 from public.university_verifications
        where user_id = v_uid and email <> v_email and verified_at >= v_proof and private.current_university(v_uid) is not null) then
      perform public.verify_with_account_email();
    end if;
  end if;

  -- Si el campus ya está pero el dominio no, la solicitud sirve para sumar ese dominio.
  if v_email is null or exists (select 1 from public.university_domains where domain = split_part(v_email, '@', 2)) then
    select c.id, c.short_name into v_campus_id, v_university from public.campuses c join public.universities u on u.short_name = c.short_name
     where c.is_active and private.university_key(c.campus) = private.university_key(v_campus)
       and private.university_key(v_name) in (private.university_key(u.short_name), private.university_key(u.name))
     limit 1;
    if found then return jsonb_build_object('status', 'campus_exists', 'campus_id', v_campus_id, 'university', v_university); end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('university_request:' || v_uid::text, 0));
  if exists (select 1 from public.university_requests where user_id = v_uid and status = 'in_review') then
    return jsonb_build_object('status', 'already_open');
  end if;

  if v_email is not null then
    v_proof := greatest(private.account_email_proof(v_uid, v_email),
      (select verified_at from public.university_verifications
        where user_id = v_uid and email = v_email and verified_at + interval '12 months' > now()));
    if v_proof is not null and (
      exists (select 1 from public.university_verifications where email = v_email and user_id <> v_uid)
      or exists (select 1 from public.university_requests where email = v_email and status = 'in_review')) then
      return jsonb_build_object('status', 'email_taken');
    end if;
  end if;

  delete from public.university_requests where user_id = v_uid and status = 'awaiting_code';
  begin
    insert into public.university_requests (user_id, name, campus, city, state, email, email_confirmed_at, status)
    values (v_uid, v_name, v_campus, v_city, p_state, v_email, v_proof,
            case when v_email is null or v_proof is not null then 'in_review' else 'awaiting_code' end)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('status', 'email_taken');
  end;
  if v_email is not null and v_proof is null then
    return jsonb_build_object('status', 'code_required', 'id', v_id);
  end if;
  perform private.notify_admins_university_request(v_id);
  return jsonb_build_object('status', 'in_review', 'id', v_id);
end;
$$;

-- Verificarse sin código cuando la cuenta de Foreign ya usa ese correo y lo confirmó.
-- status: ok (con university) | not_available (hay que pedir código, también si ya está verificada y esto no la alarga) | email_taken
create function public.verify_with_account_email()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_university text;
  v_proof timestamptz;
begin
  if v_uid is null then raise exception 'No autenticado' using errcode = '42501'; end if;
  select private.clean_university_email(u.email) into v_email from auth.users u where u.id = v_uid;
  select d.university into v_university from public.university_domains d where d.domain = split_part(v_email, '@', 2);
  v_proof := private.account_email_proof(v_uid, v_email);
  -- Si no alarga la que ya tiene, hace falta un código: decir «ok» parecería una renovación.
  if v_university is null or v_proof is null or exists (
    select 1 from public.university_verifications
     where user_id = v_uid and email = v_email and university = v_university and verified_at >= v_proof) then
    return jsonb_build_object('status', 'not_available');
  end if;
  begin
    insert into public.university_verifications as v (user_id, university, email, verified_at)
    values (v_uid, v_university, v_email, v_proof)
    on conflict (user_id) do update
      set university = excluded.university, email = excluded.email, expiry_reminders = 0,
          -- No acorta una verificación más reciente del mismo correo.
          verified_at = case when v.email = excluded.email then greatest(v.verified_at, excluded.verified_at) else excluded.verified_at end;
  exception when unique_violation then
    return jsonb_build_object('status', 'email_taken');
  end;
  return jsonb_build_object('status', 'ok', 'university', v_university);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pedir código: también a un dominio fuera de la lista, si la cuenta tiene una solicitud esperando ese correo
-- ---------------------------------------------------------------------------
alter table private.university_code_sends add column new_domain boolean not null default false;

-- status: ok (con code y send_id) | invalid_email | unknown_domain | rate_limited | daily_limit
create or replace function public.start_university_verification(p_user_id uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.clean_university_email(p_email);
  v_domain text := split_part(v_email, '@', 2);
  v_new_domain boolean;
  v_hash text;
  v_code text;
  v_send_id bigint;
begin
  if v_email is null then
    return jsonb_build_object('status', 'invalid_email');
  end if;
  v_new_domain := not exists (select 1 from public.university_domains d where d.domain = v_domain);
  if v_new_domain and (
    exists (select 1 from private.personal_email_domains p where p.domain = v_domain)
    or not exists (select 1 from public.university_requests r
                    where r.user_id = p_user_id and r.status = 'awaiting_code' and r.email = v_email)) then
    return jsonb_build_object('status', 'unknown_domain');
  end if;

  v_hash := encode(extensions.digest(v_email, 'sha256'), 'hex');
  -- Dos peticiones a la vez no deben contar los mismos envíos.
  perform pg_advisory_xact_lock(hashtextextended('university_code:' || p_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('university_code:' || v_hash, 0));

  if (select count(*) from private.university_code_sends where user_id = p_user_id and sent_at > now() - interval '1 hour') >= 3
    or (select count(*) from private.university_code_sends where email_hash = v_hash and sent_at > now() - interval '1 hour') >= 3 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  -- Tope de toda la app en las últimas 24 horas: cuida la cuota de correo y evita mandar códigos a desconocidos.
  if v_new_domain then
    perform pg_advisory_xact_lock(hashtextextended('university_code:new_domain', 0));
    if (select count(*) from private.university_code_sends where new_domain and sent_at > now() - interval '24 hours') >= 30 then
      return jsonb_build_object('status', 'daily_limit');
    end if;
  end if;

  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
  insert into private.university_code_sends (user_id, email_hash, new_domain) values (p_user_id, v_hash, v_new_domain)
  returning id into v_send_id;
  insert into private.university_codes (user_id, send_id, email, code_hash, expires_at)
  values (p_user_id, v_send_id, v_email, extensions.crypt(v_code, extensions.gen_salt('bf')), now() + interval '10 minutes')
  on conflict (user_id) do update
    set send_id = excluded.send_id, email = excluded.email, code_hash = excluded.code_hash,
        attempts = 0, expires_at = excluded.expires_at;
  return jsonb_build_object('status', 'ok', 'code', v_code, 'send_id', v_send_id);
end;
$$;

-- Los envíos a dominios nuevos se guardan 24 horas, por el tope diario.
create or replace function private.purge_university_codes()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.university_codes where expires_at <= now();
  delete from private.university_code_sends
   where sent_at <= now() - case when new_domain then interval '24 hours' else interval '1 hour' end;
$$;

-- status: ok (con university; y request_id si además había una solicitud, que pasa a revisión) |
--   in_review (con request_id: el dominio aún no está aprobado) | wrong_code (con attempts_left) | no_attempts |
--   expired | email_taken
-- email_taken solo se dice a quien ya demostró tener acceso a ese correo.
create or replace function public.confirm_university_verification(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row private.university_codes;
  v_university text;
  v_request_id uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  select * into v_row from private.university_codes where user_id = v_uid for update;
  if not found or v_row.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_row.attempts >= 5 then
    return jsonb_build_object('status', 'no_attempts');
  end if;
  if p_code is null or extensions.crypt(p_code, v_row.code_hash) <> v_row.code_hash then
    update private.university_codes set attempts = attempts + 1 where user_id = v_uid;
    if v_row.attempts + 1 >= 5 then
      return jsonb_build_object('status', 'no_attempts');
    end if;
    return jsonb_build_object('status', 'wrong_code', 'attempts_left', 4 - v_row.attempts);
  end if;

  delete from private.university_codes where user_id = v_uid;
  perform private.lock_university_domain(split_part(v_row.email, '@', 2));
  -- Se consulta otra vez por si un admin aprobó o retiró el dominio mientras el código seguía vigente.
  select d.university into v_university from public.university_domains d where d.domain = split_part(v_row.email, '@', 2);
  begin
    if v_university is not null then
      -- Quien cambia de escuela puede verificar su correo nuevo: sustituye al anterior.
      insert into public.university_verifications (user_id, university, email)
      values (v_uid, v_university, v_row.email)
      on conflict (user_id) do update
        set university = excluded.university, email = excluded.email, verified_at = now(), expiry_reminders = 0;
    elsif exists (select 1 from public.university_verifications where email = v_row.email and user_id <> v_uid) then
      return jsonb_build_object('status', 'email_taken');
    end if;
    update public.university_requests set status = 'in_review', email_confirmed_at = now()
     where user_id = v_uid and status = 'awaiting_code' and email = v_row.email
    returning id into v_request_id;
  exception when unique_violation then
    return jsonb_build_object('status', 'email_taken');
  end;
  if v_request_id is not null then
    perform private.notify_admins_university_request(v_request_id);
  end if;
  if v_university is not null then
    return jsonb_strip_nulls(jsonb_build_object('status', 'ok', 'university', v_university, 'request_id', v_request_id));
  elsif v_request_id is not null then
    return jsonb_build_object('status', 'in_review', 'request_id', v_request_id);
  end if;
  return jsonb_build_object('status', 'expired');
end;
$$;

-- ---------------------------------------------------------------------------
-- Resolver (solo admin): cierra juntas todas las solicitudes del mismo dominio. Una sin correo se resuelve sola.
-- ---------------------------------------------------------------------------
-- Activar o unir. Con p_name crea la universidad; sin p_name la une a la que ya tiene esas siglas.
-- p_campuses: [{campus, city, state, latitude, longitude, request_ids: [uuid]}]. Un campus que ya existe en esa
--   universidad solo necesita `campus`. A quien no tenía campus se le asigna el que lo incluya en request_ids o, si
--   ninguno lo hace, el que se llame como el que pidió.
-- status: ok (con university y resolved) | already_resolved | invalid_text |
--   short_name_taken y name_taken (con university y name de la que ya existe) |
--   university_not_found | campus_required | invalid_campus | domain_taken (con university)
create function public.approve_university_request(
  p_request_id uuid, p_short_name text, p_name text default null, p_campuses jsonb default '[]'
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_domain text;
  v_short text := private.clean_line(p_short_name);
  v_name text := private.clean_line(p_name);
  v_campuses jsonb := coalesce(p_campuses, '[]');
  v_owner text;
  v_taken record;
  v_ids uuid[];
  v_item jsonb;
  v_campus text;
  v_campus_id uuid;
begin
  if not (select private.is_admin()) then raise exception 'No autorizado' using errcode = '42501'; end if;
  select email_domain into v_domain from public.university_requests where id = p_request_id and status = 'in_review';
  if not found then return jsonb_build_object('status', 'already_resolved'); end if;
  if v_domain is not null then perform private.lock_university_domain(v_domain); end if;
  -- También las que esperan código: su correo sigue sin confirmar, así que no quedan verificadas.
  v_ids := array(select id from public.university_requests
    where (id = p_request_id and status = 'in_review') or (email_domain = v_domain and status in ('awaiting_code', 'in_review'))
    order by id for update);
  if not (p_request_id = any (v_ids)) then return jsonb_build_object('status', 'already_resolved'); end if;

  -- Todo se revisa antes de escribir: devolver un status no deshace lo ya guardado.
  if coalesce(private.university_key(v_short), '') = '' or char_length(v_short) > 100
    or (v_name is not null and (private.university_key(v_name) = '' or char_length(v_name) > 200)) then
    return jsonb_build_object('status', 'invalid_text');
  end if;
  -- Dos altas a la vez con las mismas siglas: la segunda espera y recibe short_name_taken.
  perform pg_advisory_xact_lock(hashtextextended('university_names', 0));
  select short_name into v_owner from public.universities
   where private.university_key(short_name) = private.university_key(v_short);
  if v_name is null then
    if v_owner is null then return jsonb_build_object('status', 'university_not_found'); end if;
    v_short := v_owner;
  else
    for v_taken in
      select u.short_name, u.name from public.universities u
       where u.short_name = v_owner or private.university_key(u.name) = private.university_key(v_name)
       order by (u.short_name = v_owner) desc nulls last limit 1
    loop
      return jsonb_build_object('status', case when v_owner is not null then 'short_name_taken' else 'name_taken' end,
        'university', v_taken.short_name, 'name', v_taken.name);
    end loop;
  end if;
  if jsonb_typeof(v_campuses) <> 'array' then return jsonb_build_object('status', 'invalid_campus'); end if;
  if v_name is not null and jsonb_array_length(v_campuses) = 0 then return jsonb_build_object('status', 'campus_required'); end if;
  for v_item in select value from jsonb_array_elements(v_campuses) loop
    v_campus := private.clean_line(v_item ->> 'campus');
    if coalesce(private.university_key(v_campus), '') = '' or char_length(v_campus) > 100
      or jsonb_typeof(coalesce(v_item -> 'request_ids', '[]')) <> 'array' then
      return jsonb_build_object('status', 'invalid_campus');
    end if;
    if not exists (select 1 from public.campuses c
                    where c.short_name = v_short and private.university_key(c.campus) = private.university_key(v_campus)) then
      if coalesce(char_length(private.clean_line(v_item ->> 'city')), 0) not between 1 and 100
        or v_item ->> 'state' = 'Extranjero' or not coalesce(private.is_origin_state(v_item ->> 'state'), false)
        or jsonb_typeof(v_item -> 'latitude') is distinct from 'number'
        or jsonb_typeof(v_item -> 'longitude') is distinct from 'number' then
        return jsonb_build_object('status', 'invalid_campus');
      end if;
      if (v_item ->> 'latitude')::numeric not between -90 and 90 or (v_item ->> 'longitude')::numeric not between -180 and 180 then
        return jsonb_build_object('status', 'invalid_campus');
      end if;
    end if;
  end loop;
  select university into v_owner from public.university_domains where domain = v_domain;
  if found and v_owner <> v_short then return jsonb_build_object('status', 'domain_taken', 'university', v_owner); end if;

  if v_name is not null then
    insert into public.universities (short_name, name) values (v_short, v_name);
  end if;
  if v_domain is not null then
    insert into public.university_domains (domain, university) values (v_domain, v_short) on conflict (domain) do nothing;
  end if;

  for v_item in select value from jsonb_array_elements(v_campuses) loop
    v_campus := private.clean_line(v_item ->> 'campus');
    select c.id into v_campus_id from public.campuses c
     where c.short_name = v_short and private.university_key(c.campus) = private.university_key(v_campus) limit 1;
    if found then
      update public.campuses set is_active = true where id = v_campus_id and not is_active;
    else
      insert into public.campuses (university, short_name, campus, city, state, latitude, longitude)
      values (v_short, v_short, v_campus, private.clean_line(v_item ->> 'city'), v_item ->> 'state',
              (v_item ->> 'latitude')::double precision, (v_item ->> 'longitude')::double precision)
      returning id into v_campus_id;
    end if;
    update public.profiles p set campus_id = v_campus_id from public.university_requests r
     where r.id = any (v_ids) and p.id = r.user_id and p.campus_id is null
       and coalesce(v_item -> 'request_ids', '[]') ? r.id::text;
  end loop;
  update public.profiles p set campus_id = c.id
    from public.university_requests r join public.campuses c on private.university_key(c.campus) = private.university_key(r.campus)
   where r.id = any (v_ids) and p.id = r.user_id and p.campus_id is null and c.short_name = v_short and c.is_active;

  -- Los 12 meses cuentan desde que confirmó el correo. Si después se verificó con otra escuela, se queda la más nueva.
  insert into public.university_verifications as v (user_id, university, email, verified_at)
  select r.user_id, v_short, r.email, r.email_confirmed_at from public.university_requests r
   where r.id = any (v_ids) and r.status = 'in_review' and r.email is not null
     and not exists (select 1 from public.university_verifications o where o.email = r.email and o.user_id <> r.user_id)
  on conflict (user_id) do update
    set university = excluded.university, email = excluded.email, verified_at = greatest(v.verified_at, excluded.verified_at),
        expiry_reminders = case when v.verified_at < excluded.verified_at then 0 else v.expiry_reminders end
    -- El mismo correo sí se actualiza: su verificación pudo quedar con la universidad de antes de retirar el dominio.
    where v.verified_at < excluded.verified_at or v.email = excluded.email;

  perform private.notify_university(r.user_id, 'university_approved', r.id,
      v_short || case when v.user_id is not null then ' ya está en Foreign y tu correo quedó verificado'
                      else ' ya está en Foreign' end)
     from public.university_requests r
     left join public.university_verifications v on v.user_id = r.user_id and v.email = r.email and v.university = v_short
    where r.id = any (v_ids);
  -- Un correo que nadie confirmó puede ser de otra persona: no se conserva.
  update public.university_requests
     set status = 'approved', university = v_short, resolved_at = now(),
         email = case when email_confirmed_at is not null then email end
   where id = any (v_ids);
  return jsonb_build_object('status', 'ok', 'university', v_short, 'resolved', cardinality(v_ids));
end;
$$;

-- status: ok (con resolved) | already_resolved | invalid_reason. Las que aún esperan código no se tocan.
create function public.reject_university_request(p_request_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_domain text;
  v_reason text := private.clean_line(p_reason);
  v_ids uuid[];
begin
  if not (select private.is_admin()) then raise exception 'No autorizado' using errcode = '42501'; end if;
  if coalesce(char_length(v_reason), 0) not between 1 and 300 then return jsonb_build_object('status', 'invalid_reason'); end if;
  select email_domain into v_domain from public.university_requests where id = p_request_id and status = 'in_review';
  if not found then return jsonb_build_object('status', 'already_resolved'); end if;
  if v_domain is not null then perform private.lock_university_domain(v_domain); end if;
  v_ids := array(select id from public.university_requests
    where status = 'in_review' and (id = p_request_id or email_domain = v_domain) order by id for update);
  if not (p_request_id = any (v_ids)) then return jsonb_build_object('status', 'already_resolved'); end if;
  update public.university_requests set status = 'rejected', rejection_reason = v_reason, resolved_at = now() where id = any (v_ids);
  perform private.notify_university(r.user_id, 'university_rejected', r.id, 'No pudimos activar tu universidad: ' || v_reason)
     from public.university_requests r where r.id = any (v_ids);
  return jsonb_build_object('status', 'ok', 'resolved', cardinality(v_ids));
end;
$$;

-- Dominios aprobados y cuántas personas perderían la insignia y Raites si se retira cada uno. Sin nombres ni correos.
create function public.admin_list_university_domains()
returns table (domain text, university text, verified_count integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select private.is_admin()) then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
    select d.domain, d.university, count(v.user_id)::int
      from public.university_domains d
      left join public.university_verifications v on split_part(v.email, '@', 2) = d.domain
        and v.university = d.university and v.verified_at + interval '12 months' > now()
     group by d.domain, d.university order by d.university, d.domain;
end;
$$;

-- ---------------------------------------------------------------------------
-- Una vez al día: avisos de vencimiento y borrado de correos
-- ---------------------------------------------------------------------------
create function private.university_daily_job()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_row record;
begin
  for v_row in
    update public.university_verifications v
       set expiry_reminders = case when v.verified_at + interval '12 months' <= now() + interval '7 days' then 2 else 1 end
     where private.current_university(v.user_id) is not null
       and ((v.expiry_reminders < 1 and v.verified_at + interval '12 months' <= now() + interval '30 days')
         or (v.expiry_reminders < 2 and v.verified_at + interval '12 months' <= now() + interval '7 days'))
    returning v.user_id, v.university,
      ceil(extract(epoch from v.verified_at + interval '12 months' - now()) / 86400)::int as days
  loop
    perform private.notify_university(v_row.user_id, 'university_expiring', null,
      'Tu correo verificado de ' || v_row.university || ' vence en ' || v_row.days || case when v_row.days = 1 then ' día' else ' días' end
        || '. Renuévalo para seguir usando Raites.');
  end loop;

  update public.university_requests set email = null
   where status = 'rejected' and email is not null and resolved_at <= now() - interval '30 days';
  -- Nadie confirmó ese correo en una semana: puede ser de otra persona.
  delete from public.university_requests where status = 'awaiting_code' and created_at <= now() - interval '7 days';
end;
$$;
-- 17:00 UTC: de día en todo México.
select cron.schedule('university-daily', '0 17 * * *', 'select private.university_daily_job()');

-- ---------------------------------------------------------------------------
-- Push: igual que en 20261223000035, más los tipos university_*
-- ---------------------------------------------------------------------------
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
      when 'plan_created' then 'Plan nuevo'
      when 'plan_joined' then 'Alguien se sumó a tu plan'
      when 'plan_updated' then 'Cambió tu plan'
      when 'plan_cancelled' then 'Plan cancelado'
      when 'plan_reminder' then 'Tu plan empieza en una hora'
      when 'plan_message' then 'Mensajes en tu plan'
      when 'university_request' then 'Universidad por revisar'
      when 'university_approved' then 'Tu universidad ya está en Foreign'
      when 'university_rejected' then 'Sobre tu solicitud de universidad'
      when 'university_expiring' then 'Renueva tu correo verificado'
      else 'Nueva notificación'
    end,
    case
      -- Avisos del sistema y reportes: sin persona. Los de lugares y planes ya traen el nombre en su texto.
      when new.from_user_id = new.user_id or new.type = 'report_created'
        or new.type like 'raite\_seat\_%' or new.type like 'plan\_%' then v_text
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
-- Permisos de ejecución
-- ---------------------------------------------------------------------------
revoke all on function private.clean_line(text), private.clean_university_email(text), private.set_campus_university(),
  private.sync_university_name(), private.check_university_domain(), private.sync_domain_university(),
  private.current_university(uuid), private.notify_university(uuid, text, uuid, text),
  private.notify_admins_university_request(uuid), private.lock_university_domain(text),
  private.account_email_proof(uuid, text), private.university_daily_job()
  from public, anon, authenticated;

revoke all on function public.my_university_verification(), public.get_university_badge(uuid),
  public.submit_university_request(text, text, text, text, text), public.verify_with_account_email(),
  public.approve_university_request(uuid, text, text, jsonb), public.reject_university_request(uuid, text),
  public.admin_list_university_domains()
  from public, anon;
grant execute on function public.my_university_verification(), public.get_university_badge(uuid),
  public.submit_university_request(text, text, text, text, text), public.verify_with_account_email(),
  public.approve_university_request(uuid, text, text, jsonb), public.reject_university_request(uuid, text),
  public.admin_list_university_domains()
  to authenticated;
