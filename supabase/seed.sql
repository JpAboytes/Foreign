-- Datos de prueba para el entorno LOCAL / CI (E2E con Maestro). Ver MyApp/.maestro/README.md.
--
-- SOLO local: `supabase db reset` / `supabase start` lo aplican contra la base de Docker (config.toml,
-- [db.seed]). NUNCA se aplica al proyecto remoto (`supabase db push` no ejecuta seeds; no uses
-- `--include-seed` contra el remoto). La contraseña es pública y obvia a propósito.
--
--   usuario  e2e.usuario@foreign.test  /  foreign-e2e-local   (id 00000000-0000-4000-8000-0000000e2e01)
--   amigo    e2e.amigo@foreign.test    /  foreign-e2e-local   (id 00000000-0000-4000-8000-0000000e2e02)
--
-- Los perfiles los crea el trigger handle_new_user() a partir de raw_user_meta_data (con terms_version = TERMS_VERSION de MyApp/services/auth.ts;
-- para que no caigan en TermsGate). Son amigos con amistad aceptada, así que el usuario ve al amigo en
-- "Mensajes" (05_chat.yaml); la sesión de chat se crea al abrir la conversación. Ninguno es admin.
-- Idempotente: se puede correr varias veces.

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-4000-8000-0000000e2e01', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'e2e.usuario@foreign.test', extensions.crypt('foreign-e2e-local', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{"name":"Usuario E2E","university":"Universidad de Prueba","origin":"Monterrey","interests":["Deportes","Música"],"terms_version":"2026-12-26","email_verified":true}'::jsonb,
   now(), now(), '', '', '', ''),
  ('00000000-0000-4000-8000-0000000e2e02', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'e2e.amigo@foreign.test', extensions.crypt('foreign-e2e-local', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{"name":"Amigo E2E","university":"Universidad de Prueba","origin":"Guadalajara","interests":["Cine","Viajes"],"terms_version":"2026-12-26","email_verified":true}'::jsonb,
   now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000e2e01', '00000000-0000-4000-8000-0000000e2e01', '00000000-0000-4000-8000-0000000e2e01', 'email',
   '{"sub":"00000000-0000-4000-8000-0000000e2e01","email":"e2e.usuario@foreign.test","email_verified":true,"phone_verified":false}'::jsonb,
   now(), now(), now()),
  ('00000000-0000-4000-8000-0000000e2e02', '00000000-0000-4000-8000-0000000e2e02', '00000000-0000-4000-8000-0000000e2e02', 'email',
   '{"sub":"00000000-0000-4000-8000-0000000e2e02","email":"e2e.amigo@foreign.test","email_verified":true,"phone_verified":false}'::jsonb,
   now(), now(), now())
on conflict do nothing;

-- Amistad aceptada (se inserta ya aceptada: no dispara la notificación de solicitud pendiente).
insert into public.friendships (id, requester_id, addressee_id, status)
values ('00000000-0000-4000-8000-0000000e2f01', '00000000-0000-4000-8000-0000000e2e01', '00000000-0000-4000-8000-0000000e2e02', 'accepted')
on conflict do nothing;

-- La migración 20261110000016 guarda en Vault la URL de send-push de PRODUCCIÓN y pg_cron también corre en local: sin
-- esto, cada push encolado aquí o en la CI llamaba a la función real (que respondía 401). Es un puerto cerrado a propósito.
select vault.update_secret(id, 'http://127.0.0.1:9/send-push')
from vault.secrets where name = 'send_push_url';
