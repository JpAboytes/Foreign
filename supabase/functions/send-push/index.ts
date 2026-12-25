// Consume public.push_queue y envía los push vía Expo Push API.
// La invoca pg_cron cada minuto (migración 0016) con el header x-cron-secret. Se despliega con
// verify_jwt desactivado: la autenticación es ese secreto, que vive solo en Vault y se valida
// con check_push_cron_secret() (ejecutable solo por service_role).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { processQueue } from './queue.ts';

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const secret = req.headers.get('x-cron-secret');
  if (!secret) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const { data: authorized, error: authError } = await supabase.rpc('check_push_cron_secret', {
    p_secret: secret,
  });
  if (authError) return Response.json({ error: authError.message }, { status: 500 });
  if (!authorized) return Response.json({ error: 'unauthorized' }, { status: 401 });

  try {
    return Response.json(await processQueue({ db: supabase, fetch }));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 });
  }
});
