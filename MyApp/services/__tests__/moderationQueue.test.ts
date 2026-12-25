import { describe, it, expect, beforeEach, jest } from '@jest/globals';

type Call = { table: string; ops: [string, any[]][] };
const mockCalls: Call[] = [];
let mockResults: Record<string, { data: any; error: any }> = {};

jest.mock('../supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const call: Call = { table, ops: [] };
      mockCalls.push(call);
      const chain: any = new Proxy(
        {},
        {
          get: (_t, op: string) => {
            if (op === 'then') {
              return (res: any, rej: any) =>
                Promise.resolve(mockResults[table] ?? { data: [], error: null }).then(res, rej);
            }
            return (...a: any[]) => {
              call.ops.push([op, a]);
              return chain;
            };
          },
        }
      );
      return chain;
    },
  },
}));

import { listOpenReports, resolveReport } from '../moderationService';

const op = (table: string, name: string) =>
  mockCalls.find((c) => c.table === table)?.ops.find(([n]) => n === name)?.[1];

describe('moderationService (cola de moderación)', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    mockResults = {};
  });

  it('listOpenReports pide solo reportes abiertos, los más antiguos primero', async () => {
    await expect(listOpenReports()).resolves.toEqual([]);
    expect(op('reports', 'eq')).toEqual(['status', 'open']);
    expect(op('reports', 'order')).toEqual(['created_at', { ascending: true }]);
  });

  it('listOpenReports añade reportero y resumen del contenido', async () => {
    const long = 'x'.repeat(300);
    mockResults = {
      reports: {
        data: [
          { id: 'r1', reporter_id: 'u1', target_type: 'post', target_id: 'p1', reason: 'Spam', status: 'open', created_at: '2026-11-03T00:00:00Z' },
          { id: 'r2', reporter_id: 'u1', target_type: 'message', target_id: 'm1', reason: 'Acoso', status: 'open', created_at: '2026-11-03T01:00:00Z' },
        ],
        error: null,
      },
      posts: { data: [{ id: 'p1', caption: long }], error: null },
      profiles: { data: [{ id: 'u1', name: 'Ana' }], error: null },
    };
    const [first, second] = await listOpenReports();
    expect(first.reporterName).toBe('Ana');
    expect(first.targetSummary).toHaveLength(141);
    expect(first.targetSummary?.endsWith('…')).toBe(true);
    expect(second.targetSummary).toBeUndefined();
  });

  it('listOpenReports resume el texto de los mensajes reportados', async () => {
    mockResults = {
      reports: {
        data: [{ id: 'r2', reporter_id: 'u1', target_type: 'message', target_id: 'm1', reason: 'Acoso', status: 'open', created_at: 'd' }],
        error: null,
      },
      messages: { data: [{ id: 'm1', text: '  hola feo  ' }], error: null },
    };
    const [r] = await listOpenReports();
    expect(r.targetSummary).toBe('hola feo');
    expect(op('messages', 'in')).toEqual(['id', ['m1']]);
  });

  it('listOpenReports dice qué anuncio de vivienda es y si está oculto', async () => {
    const report = (id: string, target_id: string) =>
      ({ id, reporter_id: 'u1', target_type: 'housing_listing', target_id, reason: 'Otro', status: 'open', created_at: 'd' });
    mockResults = {
      reports: { data: [report('r1', '11111111-1111-4111-8111-11111111AAAA'), report('r2', 'no-es-un-id')], error: null },
      housing_listings: {
        data: [{ id: '11111111-1111-4111-8111-11111111aaaa', kind: 'room', zone: 'La Mesa', price_mxn: 3900, description: 'Aparta hoy', hidden_at: 'x' }],
        error: null,
      },
    };
    const [first, second] = await listOpenReports();
    expect(first).toMatchObject({
      targetSummary: 'Tengo cuarto en La Mesa, $3,900 al mes. Aparta hoy',
      listingHidden: true,
    });
    expect(second.targetSummary).toBeUndefined();
    expect(second.listingHidden).toBeUndefined();
    expect(op('housing_listings', 'in')).toEqual(['id', ['11111111-1111-4111-8111-11111111aaaa']]);

    mockResults.housing_listings = { data: null, error: { message: 'red' } };
    await expect(listOpenReports()).rejects.toEqual({ message: 'red' });
  });

  it('listOpenReports muestra ruta y notas completas de los raites reportados', async () => {
    const notes = `Cobro 500. ${'x'.repeat(300)}`;
    const report = (id: string, target_id: string) =>
      ({ id, reporter_id: 'u1', target_type: 'raite', target_id, reason: 'Otro', status: 'open', created_at: 'd' });
    mockResults = {
      reports: { data: [report('r1', 't1'), report('r2', 'borrado')], error: null },
      raites: { data: [{ id: 't1', origin: 'Mexicali', destination: 'Tijuana', notes }], error: null },
    };
    const [first, second] = await listOpenReports();
    expect(first.targetSummary).toBe(`Mexicali a Tijuana. Notas: ${notes}`);
    expect(second.targetSummary).toBeUndefined();
  });

  it('listOpenReports muestra los planes y mensajes de plan reportados', async () => {
    const planId = '11111111-1111-4111-8111-111111111111';
    const messageId = '22222222-2222-4222-8222-222222222222';
    const report = (id: string, target_type: string, target_id: string) =>
      ({ id, reporter_id: 'u1', target_type, target_id, reason: 'Otro', status: 'open', created_at: 'd' });
    mockResults = {
      reports: { data: [report('r1', 'plan', planId), report('r2', 'plan_message', messageId)], error: null },
      plans: { data: [{ id: planId, title: 'Fiesta', place: 'Mi casa', details: 'Cooperación 500' }], error: null },
      plan_messages: { data: [{ id: messageId, text: 'mensaje feo' }], error: null },
    };
    const [plan, message] = await listOpenReports();
    expect(plan.targetSummary).toBe('Fiesta, en Mi casa. Detalles: Cooperación 500');
    expect(message.targetSummary).toBe('mensaje feo');
  });

  it('listOpenReports no falla si el resumen no se puede obtener', async () => {
    mockResults = {
      reports: {
        data: [{ id: 'r1', reporter_id: 'u1', target_type: 'comment', target_id: 'c1', reason: 'Spam', status: 'open', created_at: 'd' }],
        error: null,
      },
      comments: { data: null, error: { message: 'boom' } },
    };
    const [r] = await listOpenReports();
    expect(r.targetSummary).toBeUndefined();
  });

  it('listOpenReports propaga el error de la consulta principal', async () => {
    mockResults = { reports: { data: null, error: { code: '42501' } } };
    await expect(listOpenReports()).rejects.toEqual({ code: '42501' });
  });

  it('resolveReport actualiza estado y revisor solo si sigue abierto', async () => {
    await resolveReport('r1', 'admin1', 'dismissed');
    const update = op('reports', 'update')![0];
    expect(update).toMatchObject({ status: 'dismissed', reviewed_by: 'admin1' });
    expect(typeof update.reviewed_at).toBe('string');
    const eqs = mockCalls[0].ops.filter(([n]) => n === 'eq').map(([, a]) => a);
    expect(eqs).toEqual([['id', 'r1'], ['status', 'open']]);
  });

  it('resolveReport propaga errores', async () => {
    mockResults = { reports: { data: null, error: { code: '42501' } } };
    await expect(resolveReport('r1', 'u1', 'reviewed')).rejects.toEqual({ code: '42501' });
  });
});
