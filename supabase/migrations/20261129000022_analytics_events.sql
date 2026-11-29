-- Analítica básica propia: eventos de uso de la app, sin PII.
-- La tabla NO guarda correo, nombre, texto del usuario, IDs de contenido, ubicación ni identificadores
-- de dispositivo. Solo: quién (user_id, para conteo de usuarios activos), qué (name), contexto mínimo en
-- props (valores categóricos o numéricos sanitizados por el cliente), plataforma y versión de la app.
-- Los clientes solo pueden insertar eventos propios; solo un admin puede leerlos. No hay update/delete.

create table public.analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,63}$'),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 2048),
  platform text check (platform in ('ios', 'android', 'web')),
  app_version text check (length(app_version) <= 32),
  created_at timestamptz not null default now()
);
comment on table public.analytics_events is
  'Eventos de analítica básica. Sin PII: no guarda texto del usuario, IDs de contenido ni datos de dispositivo.';

alter table public.analytics_events enable row level security;
revoke all on table public.analytics_events from anon;

create index analytics_events_user_id_idx on public.analytics_events (user_id);
create index analytics_events_created_at_idx on public.analytics_events (created_at);

create policy "analytics_events_insert_own" on public.analytics_events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "analytics_events_select_admin" on public.analytics_events
  for select to authenticated using ((select public.is_admin()));
