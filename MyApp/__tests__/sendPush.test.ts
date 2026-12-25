import { MAX_ATTEMPTS, SEND_LIMIT_MS, TIME_BUDGET_MS, processQueue } from '../../supabase/functions/send-push/queue';

type Row = Record<string, any>;

// Base mínima en memoria con las llamadas que usa processQueue.
function fakeDb(tables: { push_queue: Row[]; push_tokens: Row[] }) {
  const failures: Record<string, boolean> = {};
  const from = (table: 'push_queue' | 'push_tokens') => {
    const filters: ((row: Row) => boolean)[] = [];
    let op = 'select';
    let patch: Row = {};
    const query: any = {
      select: () => query,
      update: (value: Row) => ((op = 'update'), (patch = value), query),
      delete: () => ((op = 'delete'), query),
      eq: (key: string, value: unknown) => (filters.push((row) => row[key] === value), query),
      in: (key: string, values: unknown[]) => (filters.push((row) => values.includes(row[key])), query),
      order: () => query,
      limit: () => query,
      then: (resolve: (result: unknown) => void) => {
        const failure = `${op} ${table}${patch.status ? ` ${patch.status}` : ''}`;
        if (failures[failure]) return resolve({ data: null, error: { message: 'sin conexión' } });
        const rows = tables[table].filter((row) => filters.every((match) => match(row)));
        const data = rows.map((row) => ({ ...row }));
        if (op === 'update') rows.forEach((row) => Object.assign(row, patch));
        if (op === 'delete') tables[table] = tables[table].filter((row) => !rows.includes(row));
        resolve({ data, error: null });
      },
    };
    return query;
  };
  return { from, failures, tables };
}

const job = (extra: Row = {}): Row => ({
  id: 'j1',
  user_id: 'ana',
  title: 'Nuevo mensaje',
  body: 'Beto: hola',
  data: { type: 'chat_message' },
  status: 'pending',
  attempts: 0,
  profile: { notifications_enabled: true },
  ...extra,
});

const response = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
const ok = { status: 'ok', id: 'x' };
const ticketError = (error: string) => ({ status: 'error', message: 'Token[secreto]', details: { error } });

function setup(jobs: Row[] = [job()], tokens = ['t1']) {
  const db = fakeDb({ push_queue: jobs, push_tokens: tokens.map((token) => ({ token, user_id: 'ana' })) });
  const send = jest.fn();
  const run = (now?: () => number) => processQueue({ db, fetch: send as unknown as typeof fetch, now });
  const sentTo = () => send.mock.calls.map(([, init]) => JSON.parse(init.body).map((m: Row) => m.to));
  return { db, send, run, sentTo };
}

describe('send-push', () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => logged.mockRestore());

  it('manda el aviso a todos los dispositivos y lo marca como enviado', async () => {
    const { db, send, run } = setup([job()], ['t1', 't2']);
    send.mockResolvedValue(response(200, { data: [ok, ok] }));

    expect(await run()).toEqual({ processed: 1, sent: 1, failed: 0 });
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual(
      ['t1', 't2'].map((to) => ({
        to,
        title: 'Nuevo mensaje',
        body: 'Beto: hola',
        data: { type: 'chat_message' },
        sound: 'default',
      }))
    );
    expect(db.tables.push_queue[0]).toMatchObject({ status: 'sent', attempts: 1, sent_at: expect.any(String) });
  });

  it('no manda push a quien apagó «Notificaciones»', async () => {
    const { db, send, run } = setup([job({ profile: { notifications_enabled: false } })]);
    await run();
    expect(send).not.toHaveBeenCalled();
    expect(db.tables.push_queue[0].status).toBe('sent');
  });

  it('si no puede leer los dispositivos, reintenta en vez de darlo por enviado', async () => {
    const { db, send, run } = setup();
    db.failures['select push_tokens'] = true;
    await run();
    expect(send).not.toHaveBeenCalled();
    expect(db.tables.push_queue[0]).toMatchObject({ status: 'pending', attempts: 1 });
  });

  it.each([
    ['Expo está caído', () => Promise.resolve(response(503, null))],
    ['hay demasiados envíos', () => Promise.resolve(response(429, { errors: [{ code: 'TOO_MANY_REQUESTS' }] }))],
    ['no hay red', () => Promise.reject(new Error('red'))],
    ['Expo pide ir más lento', () => Promise.resolve(response(200, { data: [ticketError('MessageRateExceeded')] }))],
  ])('si %s, reintenta hasta el máximo y luego falla', async (_, answer) => {
    const { db, send, run } = setup();
    send.mockImplementation(answer);
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      await run();
      expect(db.tables.push_queue[0]).toMatchObject({ status: 'pending', attempts: i });
    }
    await run();
    expect(db.tables.push_queue[0]).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS });
  });

  it('un error de credenciales queda como fallido, no como enviado, y no se registra el token', async () => {
    const { db, send, run } = setup();
    send.mockResolvedValue(response(200, { data: [ticketError('InvalidCredentials')] }));
    expect(await run()).toEqual({ processed: 1, sent: 0, failed: 1 });
    expect(db.tables.push_queue[0]).toMatchObject({ status: 'failed', attempts: 1 });
    expect(JSON.stringify(logged.mock.calls)).toContain('InvalidCredentials');
    expect(JSON.stringify(logged.mock.calls)).not.toContain('secreto');
  });

  it('borra solo el token inválido y no repite a quien ya lo recibió', async () => {
    const { db, send, run } = setup([job()], ['t1', 't2', 't3']);
    send.mockResolvedValue(
      response(200, { data: [ok, ticketError('DeviceNotRegistered'), ticketError('MessageRateExceeded')] })
    );
    await run();
    expect(db.tables.push_tokens.map((t) => t.token)).toEqual(['t1', 't3']);
    expect(db.tables.push_queue[0].status).toBe('sent');
  });

  it('si Expo rechaza el grupo por un token, manda a los demás uno por uno', async () => {
    const { db, send, run, sentTo } = setup([job()], ['viejo', 't2']);
    send
      .mockResolvedValueOnce(response(400, { errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS' }] }))
      .mockResolvedValueOnce(response(400, { errors: [{ code: 'VALIDATION_ERROR' }] }))
      .mockResolvedValueOnce(response(200, { data: [ok] }));
    await run();
    expect(sentTo()).toEqual([['viejo', 't2'], ['viejo'], ['t2']]);
    expect(db.tables.push_queue[0].status).toBe('sent');
  });

  it('dos corridas al mismo tiempo no mandan el mismo aviso dos veces', async () => {
    const { send, run } = setup();
    send.mockResolvedValue(response(200, { data: [ok] }));
    const results = await Promise.all([run(), run()]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.processed).sort()).toEqual([0, 1]);
  });

  it('si no se guarda el resultado, el aviso se repite un máximo de veces, no cada minuto', async () => {
    const { db, send, run } = setup();
    send.mockResolvedValue(response(200, { data: [ok] }));
    db.failures['update push_queue sent'] = true;
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) await run();
    expect(send).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(db.tables.push_queue[0].status).toBe('failed');
  });

  it('al mandar uno por uno no se pasa del límite, aunque Expo tarde', async () => {
    const { send, run } = setup([job()], ['t1', 't2', 't3', 't4']);
    let clock = 0;
    send.mockImplementation(async () => {
      clock += SEND_LIMIT_MS / 2;
      return response(400, null);
    });
    await run(() => clock);
    expect(send).toHaveBeenCalledTimes(2); // el grupo y un token; los demás ya no caben
  });

  it('deja para la siguiente corrida lo que no cabe en el tiempo', async () => {
    const { db, send, run } = setup([job(), job({ id: 'j2' })]);
    let clock = 0;
    send.mockImplementation(async () => {
      clock += TIME_BUDGET_MS;
      return response(200, { data: [ok] });
    });
    expect((await run(() => clock)).processed).toBe(1);
    expect(db.tables.push_queue.map((j) => [j.status, j.attempts])).toEqual([['sent', 1], ['pending', 0]]);
  });
});
