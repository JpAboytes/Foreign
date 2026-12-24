// Lógica de send-push, sin dependencias de Deno para poder probarla con Jest
// (MyApp/__tests__/sendPush.test.ts).

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH = 100;
export const MAX_ATTEMPTS = 3;
// pg_cron llama cada minuto y la corrida debe acabar antes de la siguiente, para que dos no manden lo mismo: después de
// TIME_BUDGET_MS no se toman más avisos y ningún envío a Expo pasa de SEND_LIMIT_MS.
export const TIME_BUDGET_MS = 40_000;
export const SEND_LIMIT_MS = 50_000;
const REQUEST_TIMEOUT_MS = 10_000;

// Errores de Expo que no se arreglan reintentando.
const PERMANENT_ERRORS = ['DeviceNotRegistered', 'InvalidCredentials', 'MismatchSenderId', 'MessageTooBig'];

type Job = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  attempts: number;
  profile: { notifications_enabled: boolean } | null;
};
type Message = Pick<Job, 'title' | 'body' | 'data'> & { to: string; sound: 'default' };
type Ticket = { status: string; details?: { error?: string } };
type Outcome = 'sent' | 'retry' | 'failed';

export type Deps = {
  // Cliente de Supabase con service role. Sin tipar: este archivo no importa supabase-js.
  // deno-lint-ignore no-explicit-any
  db: any;
  fetch: typeof fetch;
  now?: () => number;
};
type Run = { db: Deps['db']; fetch: typeof fetch; now: () => number; deadline: number };

async function post(run: Run, messages: Message[]): Promise<{ status: number; tickets: Ticket[] | null }> {
  try {
    const res = await run.fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(Math.max(0, Math.min(REQUEST_TIMEOUT_MS, run.deadline - run.now()))),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, tickets: res.ok && Array.isArray(body?.data) ? body.data : null };
  } catch {
    return { status: 0, tickets: null }; // sin red o sin respuesta a tiempo
  }
}

async function send(run: Run, messages: Message[]): Promise<Outcome> {
  const { status, tickets } = await post(run, messages);

  if (!tickets) {
    const rejected = status >= 400 && status < 500 && status !== 429;
    // Expo rechaza el envío completo si un token no sirve (p. ej. es de otro proyecto de Expo): se manda uno por uno.
    if (rejected && messages.length > 1) {
      const outcomes: Outcome[] = [];
      for (const message of messages) {
        outcomes.push(run.now() < run.deadline ? await send(run, [message]) : 'retry');
      }
      return summarize(outcomes);
    }
    console.error('send-push: Expo no aceptó el envío', status);
    return rejected ? 'failed' : 'retry';
  }

  const errors = tickets.map((t) => (t.status === 'ok' ? null : (t.details?.error ?? 'desconocido')));
  const dead = messages.filter((_, i) => errors[i] === 'DeviceNotRegistered').map((m) => m.to);
  if (dead.length) {
    const { error } = await run.db.from('push_tokens').delete().in('token', dead);
    if (error) console.error('send-push: no se borraron tokens inválidos', error.message);
  }
  // Solo el código: el mensaje de Expo trae el token.
  const others = errors.filter((e) => e && e !== 'DeviceNotRegistered');
  if (others.length) console.error('send-push: Expo reportó errores', others.join(', '));

  return summarize(errors.map((e) => (!e ? 'sent' : PERMANENT_ERRORS.includes(e) ? 'failed' : 'retry')));
}

// Si llegó a algún dispositivo no se reintenta: los que ya lo recibieron lo verían repetido.
function summarize(outcomes: Outcome[]): Outcome {
  if (outcomes.includes('sent')) return 'sent';
  return outcomes.includes('retry') ? 'retry' : 'failed';
}

async function deliver(run: Run, job: Job): Promise<Outcome> {
  // El usuario apagó «Notificaciones» en Configuración: el aviso queda en la app, sin push.
  if (job.profile?.notifications_enabled === false) return 'sent';

  const { data: tokens, error } = await run.db.from('push_tokens').select('token').eq('user_id', job.user_id);
  if (error) {
    console.error('send-push: no se leyeron los tokens', error.message);
    return 'retry';
  }
  if (!tokens.length) return 'sent'; // sin dispositivos: nada que enviar

  return send(
    run,
    tokens.map((t: { token: string }) => ({
      to: t.token,
      title: job.title,
      body: job.body,
      data: job.data,
      sound: 'default',
    })),
  );
}

/** Atiende los pendientes de push_queue. Lo que no alcance a salir queda para la siguiente corrida. */
export async function processQueue(deps: Deps): Promise<{ processed: number; sent: number; failed: number }> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const run: Run = { db: deps.db, fetch: deps.fetch, now, deadline: startedAt + SEND_LIMIT_MS };

  const { data: jobs, error } = await deps.db
    .from('push_queue')
    .select('id, user_id, title, body, data, attempts, profile:profiles(notifications_enabled)')
    .eq('status', 'pending')
    .order('created_at')
    .limit(BATCH);
  if (error) throw new Error(error.message);

  const result = { processed: 0, sent: 0, failed: 0 };
  for (const job of jobs as Job[]) {
    if (now() - startedAt >= TIME_BUDGET_MS) break;

    // Se cuenta el intento ANTES de enviar: si después falla la escritura, no se repite sin fin. La condición sobre
    // `attempts` evita que dos corridas tomen el mismo aviso.
    const exhausted = job.attempts >= MAX_ATTEMPTS;
    const attempts = exhausted ? job.attempts : job.attempts + 1;
    const { data: claimed, error: claimError } = await deps.db
      .from('push_queue')
      .update(exhausted ? { status: 'failed' } : { attempts })
      .eq('id', job.id)
      .eq('status', 'pending')
      .eq('attempts', job.attempts)
      .select('id');
    if (claimError) console.error('send-push: no se pudo tomar un aviso', claimError.message);
    if (claimError || !claimed.length) continue;

    result.processed++;
    if (exhausted) {
      result.failed++;
      continue;
    }

    const outcome = await deliver(run, job);
    if (outcome === 'sent') result.sent++;
    else result.failed++;
    if (outcome === 'retry' && attempts < MAX_ATTEMPTS) continue; // sigue pendiente

    const { error: updateError } = await deps.db
      .from('push_queue')
      .update(outcome === 'sent' ? { status: 'sent', sent_at: new Date(now()).toISOString() } : { status: 'failed' })
      .eq('id', job.id)
      .eq('attempts', attempts);
    if (updateError) console.error('send-push: no se guardó el resultado', updateError.message);
  }
  return result;
}
