// Manda el código para verificar el correo de la universidad.
// verify_jwt activo (valor por defecto al desplegar; no usar --no-verify-jwt).
// El user_id sale SIEMPRE del JWT. Secretos: RESEND_API_KEY y UNIVERSITY_EMAIL_FROM («Foreign <codigos@dominio>»).
// No registrar en logs el correo ni el código.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

// unknown_domain: ni está en la lista ni hay una solicitud de esta cuenta esperando ese correo.
// daily_limit: se acabaron los códigos del día para dominios fuera de la lista; los aprobados siguen saliendo.
const HTTP_STATUS: Record<string, number> = { invalid_email: 400, unknown_domain: 400, rate_limited: 429, daily_limit: 429 };

async function sendEmail(apiKey: string, from: string, to: string, code: string): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Tu código de Foreign',
      text: `Tu código para verificar tu correo en Foreign es ${code}\n\nVence en 10 minutos. Si no lo pediste, ignora este correo y no compartas el código.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ status: 'method_not_allowed' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ status: 'unauthenticated' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user || user.is_anonymous) return json({ status: 'unauthenticated' }, 401);

  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('UNIVERSITY_EMAIL_FROM');
  if (!apiKey || !from) {
    console.error('send-university-code: faltan RESEND_API_KEY o UNIVERSITY_EMAIL_FROM');
    return json({ status: 'unavailable' }, 503);
  }

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

  const { data, error } = await admin.rpc('start_university_verification', { p_user_id: user.id, p_email: email });
  if (error) {
    console.error('send-university-code: no se pudo crear el código', error.code);
    return json({ status: 'unavailable' }, 500);
  }
  if (data.status !== 'ok') return json({ status: data.status }, HTTP_STATUS[data.status] ?? 400);

  try {
    await sendEmail(apiKey, from, email, data.code);
  } catch (e) {
    console.error('send-university-code: el correo no salió', e instanceof Error ? e.message : 'error');
    await admin.rpc('discard_university_code', { p_send_id: data.send_id });
    return json({ status: 'unavailable' }, 502);
  }
  return json({ status: 'ok' });
});
