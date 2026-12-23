-- Verificación del correo de la universidad (entrega 2 de raites programados).
-- Spec: docs/specs/2026-12-23-raites-programados.md
--
-- Flujo: la Edge Function send-university-code identifica al usuario por su JWT, llama a
-- start_university_verification() (solo service_role), que devuelve el código en claro una sola vez, y lo
-- manda por correo. La app confirma con confirm_university_verification(), que usa auth.uid().
--
-- Las dos funciones devuelven jsonb con `status` en vez de lanzar errores: un intento fallido tiene que
-- quedar guardado, y una excepción desharía el contador.

-- ---------------------------------------------------------------------------
-- Catálogo de dominios: solo un admin lo edita, sin publicar otra versión de la app
-- ---------------------------------------------------------------------------
create table public.university_domains (
  domain text primary key check (domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  -- Mismas siglas que campuses.short_name.
  university text not null check (char_length(university) between 1 and 100),
  created_at timestamptz not null default now()
);
alter table public.university_domains enable row level security;
create policy "university_domains_select" on public.university_domains for select to authenticated using (true);
create policy "university_domains_insert_admin" on public.university_domains for insert to authenticated
  with check ((select private.is_admin()));
create policy "university_domains_update_admin" on public.university_domains for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "university_domains_delete_admin" on public.university_domains for delete to authenticated
  using ((select private.is_admin()));
revoke all on public.university_domains from anon, authenticated;
grant select, insert, update, delete on public.university_domains to authenticated;

insert into public.university_domains (domain, university) values ('cetys.edu.mx', 'CETYS');

-- ---------------------------------------------------------------------------
-- Verificaciones: cada quien lee solo la suya y nadie escribe desde la app
-- ---------------------------------------------------------------------------
create table public.university_verifications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  university text not null,
  email text not null unique,
  verified_at timestamptz not null default now()
);
alter table public.university_verifications enable row level security;
create policy "university_verifications_select_own" on public.university_verifications for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.university_verifications from anon, authenticated;
grant select on public.university_verifications to authenticated;

-- ---------------------------------------------------------------------------
-- Códigos y envíos: fuera de la API
-- ---------------------------------------------------------------------------
create table private.university_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Envío al que pertenece el código: si ese correo falla, solo se anula este código y no uno más nuevo.
  send_id bigint not null,
  email text not null,
  code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null
);
alter table private.university_codes enable row level security;

-- Para el límite de envíos. Guarda un hash del correo, no el correo, y sobrevive al borrado de la cuenta para
-- que nadie se salte el límite de un buzón creando cuentas. purge-university-codes borra las de más de una hora.
create table private.university_code_sends (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  email_hash text not null,
  sent_at timestamptz not null default now()
);
alter table private.university_code_sends enable row level security;
create index university_code_sends_user_id_idx on private.university_code_sends (user_id);
create index university_code_sends_email_hash_idx on private.university_code_sends (email_hash);
revoke all on private.university_codes, private.university_code_sends from public, anon, authenticated;

-- status: ok (con code y send_id) | invalid_email | unknown_domain | rate_limited
create function public.start_university_verification(p_user_id uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_hash text;
  v_code text;
  v_send_id bigint;
begin
  -- Sin «+»: ana+1@ y ana+2@ llegan al mismo buzón y verificarían varias cuentas.
  if v_email is null or char_length(v_email) > 254 or char_length(split_part(v_email, '@', 1)) > 64
    or v_email !~ '^[a-z0-9_]+([.-]+[a-z0-9_]+)*@[a-z0-9.-]+$' or v_email like '%..%' then
    return jsonb_build_object('status', 'invalid_email');
  end if;
  if not exists (select 1 from public.university_domains d where d.domain = split_part(v_email, '@', 2)) then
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

  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
  insert into private.university_code_sends (user_id, email_hash) values (p_user_id, v_hash) returning id into v_send_id;
  insert into private.university_codes (user_id, send_id, email, code_hash, expires_at)
  values (p_user_id, v_send_id, v_email, extensions.crypt(v_code, extensions.gen_salt('bf')), now() + interval '10 minutes')
  on conflict (user_id) do update
    set send_id = excluded.send_id, email = excluded.email, code_hash = excluded.code_hash,
        attempts = 0, expires_at = excluded.expires_at;
  return jsonb_build_object('status', 'ok', 'code', v_code, 'send_id', v_send_id);
end;
$$;
revoke all on function public.start_university_verification(uuid, text) from public, anon, authenticated;
grant execute on function public.start_university_verification(uuid, text) to service_role;

-- Si el correo no salió, anula ese código. El envío sigue contando para el límite: devolverlo dejaría probar
-- códigos sin tope mientras los correos fallan (el código ya es válido durante el envío).
create function public.discard_university_code(p_send_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.university_codes where send_id = p_send_id;
$$;
revoke all on function public.discard_university_code(bigint) from public, anon, authenticated;
grant execute on function public.discard_university_code(bigint) to service_role;

-- Los códigos guardan el correo: se borran al vencer, aunque nadie vuelva a pedir otro.
create function private.purge_university_codes()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.university_codes where expires_at <= now();
  delete from private.university_code_sends where sent_at <= now() - interval '1 hour';
$$;
revoke all on function private.purge_university_codes() from public, anon, authenticated;
select cron.schedule('purge-university-codes', '*/15 * * * *', 'select private.purge_university_codes()');

-- status: ok (con university) | wrong_code (con attempts_left) | no_attempts | expired | email_taken
-- email_taken solo se dice a quien ya demostró tener acceso a ese correo.
create function public.confirm_university_verification(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row private.university_codes;
  v_university text;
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
  -- Se consulta otra vez por si un admin retiró el dominio mientras el código seguía vigente.
  select d.university into v_university from public.university_domains d where d.domain = split_part(v_row.email, '@', 2);
  if v_university is null then
    return jsonb_build_object('status', 'expired');
  end if;
  begin
    -- Quien cambia de escuela puede verificar su correo nuevo: sustituye al anterior.
    insert into public.university_verifications (user_id, university, email)
    values (v_uid, v_university, v_row.email)
    on conflict (user_id) do update
      set university = excluded.university, email = excluded.email, verified_at = now();
  exception when unique_violation then
    return jsonb_build_object('status', 'email_taken');
  end;
  return jsonb_build_object('status', 'ok', 'university', v_university);
end;
$$;
revoke all on function public.confirm_university_verification(text) from public, anon;
grant execute on function public.confirm_university_verification(text) to authenticated;
