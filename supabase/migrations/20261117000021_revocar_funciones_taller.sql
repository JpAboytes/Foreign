-- Advisors de seguridad (2026-11-17): las funciones SECURITY DEFINER
-- public.taller_reset(text) y public.taller_set_poll(smallint, text) son restos
-- de un taller/prototipo. La app (MyApp/) y las migraciones no las usan, pero
-- anon y authenticated podian ejecutarlas por /rest/v1/rpc.
-- Se revoca EXECUTE; no se borran funciones ni datos (taller_clave se conserva).
-- Si algun dia se necesitan de nuevo, se pueden volver a conceder a un rol concreto.

-- Idempotente: estas funciones solo existen en el proyecto remoto (restos del taller, creadas a mano
-- fuera de las migraciones). En una base nueva (supabase start / CI) no existen y un REVOKE directo
-- fallaria con 42883; aqui solo se revoca si existen. Efecto en el remoto: identico al original.
do $$
begin
  if to_regprocedure('public.taller_reset(text)') is not null then
    revoke execute on function public.taller_reset(text) from public, anon, authenticated;
  end if;
  if to_regprocedure('public.taller_set_poll(smallint, text)') is not null then
    revoke execute on function public.taller_set_poll(smallint, text) from public, anon, authenticated;
  end if;
end $$;
