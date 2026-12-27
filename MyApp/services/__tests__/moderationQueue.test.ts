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

jest.mock('../monitoring', () => ({ logError: jest.fn() }));
const mockSign = jest.fn<(paths: string[]) => Promise<Map<string, string>>>();
jest.mock('../planService', () => ({ signPlanPhotos: (paths: string[]) => mockSign(paths) }));

import { deleteForumAnswer, listOpenReports, resolveReport } from '../moderationService';

const ID1 = '11111111-1111-4111-8111-11111111aaaa';
const ID2 = '22222222-2222-4222-8222-222222222222';
const report = (id: string, target_type: string, target_id: string) =>
  ({ id, reporter_id: 'u1', target_type, target_id, reason: 'Otro', status: 'open', created_at: 'd' });

const op = (table: string, name: string) =>
  mockCalls.find((c) => c.table === table)?.ops.find(([n]) => n === name)?.[1];

describe('moderationService (cola de moderación)', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    mockResults = {};
    mockSign.mockReset().mockResolvedValue(new Map());
  });

  it('listOpenReports pide solo reportes abiertos, los más antiguos primero', async () => {
    await expect(listOpenReports()).resolves.toEqual([]);
    expect(op('reports', 'eq')).toEqual(['status', 'open']);
    expect(op('reports', 'order')).toEqual(['created_at', { ascending: true }]);
  });

  it('listOpenReports añade reportero y el texto completo con la foto de la publicación', async () => {
    const long = 'x'.repeat(300);
    mockResults = {
      reports: { data: [report('r1', 'post', ID1.toUpperCase()), report('r2', 'post', ID2), report('r3', 'message', ID1)], error: null },
      posts: {
        data: [{ id: ID1, caption: ` ${long} `, image_url: 'https://foto' }, { id: ID2, caption: '', image_url: null }],
        error: null,
      },
      profiles: { data: [{ id: 'u1', name: 'Ana' }], error: null },
    };
    const [first, second, third] = await listOpenReports();
    expect(first).toMatchObject({
      reporterName: 'Ana', targetSummary: long, targetPhotos: [{ path: 'https://foto', url: 'https://foto' }],
    });
    // Sin texto también se puede borrar.
    expect(second).toMatchObject({ targetSummary: 'Sin texto', targetPhotos: [] });
    expect(third.targetSummary).toBeUndefined();
  });

  it('listOpenReports muestra los lugares reportados con todas sus fotos', async () => {
    mockResults = {
      reports: { data: [report('r1', 'map_location', ID1), report('r2', 'map_location', ID2)], error: null },
      map_locations: {
        data: [
          { id: ID1, title: 'Tacos', description: ' Muy malos ', image_urls: ['a', 'b', 'a'] },
          { id: ID2, title: 'Parque', description: '', image_urls: [] },
        ],
        error: null,
      },
    };
    const [tacos, park] = await listOpenReports();
    expect(tacos.targetSummary).toBe('Tacos. Muy malos');
    expect(tacos.targetPhotos?.map(({ url }) => url)).toEqual(['a', 'b']);
    expect(park.targetSummary).toBe('Parque');
  });

  it('un reporte con un id inventado no deja sin resumen a los demás', async () => {
    const types = ['post', 'comment', 'forum_question', 'forum_answer', 'message', 'user', 'map_location', 'raite', 'plan', 'plan_message'];
    const tables = ['posts', 'comments', 'forum_questions', 'forum_answers', 'messages', 'map_locations', 'raites', 'plans', 'plan_messages'];
    mockResults = {
      reports: { data: types.flatMap((type) => [report(`${type}-1`, type, 'no-es-un-id'), report(`${type}-2`, type, ID1)]), error: null },
    };
    await listOpenReports();
    expect(tables.map((table) => op(table, 'in'))).toEqual(tables.map(() => ['id', [ID1]]));
    // profiles se consulta también por los reporteros.
    const profiles = mockCalls.filter((c) => c.table === 'profiles').map((c) => c.ops.find(([n]) => n === 'in')?.[1]);
    expect(profiles).toEqual(expect.arrayContaining([['id', [ID1]], ['id', ['u1']]]));
  });

  it('listOpenReports resume el texto de los mensajes reportados', async () => {
    mockResults = {
      reports: { data: [report('r2', 'message', ID1)], error: null },
      messages: { data: [{ id: ID1, text: '  hola feo  ' }], error: null },
    };
    const [r] = await listOpenReports();
    expect(r.targetSummary).toBe('hola feo');
  });

  it('listOpenReports dice qué anuncio de vivienda es y si está oculto', async () => {
    mockResults = {
      reports: { data: [report('r1', 'housing_listing', ID1.toUpperCase()), report('r2', 'housing_listing', 'no-es-un-id')], error: null },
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
    mockResults = {
      reports: { data: [report('r1', 'raite', ID1), report('r2', 'raite', ID2)], error: null },
      raites: { data: [{ id: ID1, origin: 'Mexicali', destination: 'Tijuana', notes }], error: null },
    };
    const [first, second] = await listOpenReports();
    expect(first.targetSummary).toBe(`Mexicali a Tijuana. Notas: ${notes}`);
    expect(second.targetSummary).toBeUndefined();
  });

  it('listOpenReports muestra los planes y mensajes de plan reportados', async () => {
    const planId = '11111111-1111-4111-8111-111111111111';
    const messageId = '22222222-2222-4222-8222-222222222222';
    mockResults = {
      reports: { data: [report('r1', 'plan', planId), report('r2', 'plan_message', messageId)], error: null },
      plans: { data: [{ id: planId, title: 'Fiesta', place: 'Mi casa', details: 'Cooperación 500' }], error: null },
      plan_messages: { data: [{ id: messageId, text: 'mensaje feo' }], error: null },
    };
    const [plan, message] = await listOpenReports();
    expect(plan.targetSummary).toBe('Fiesta, en Mi casa. Detalles: Cooperación 500');
    expect(message.targetSummary).toBe('mensaje feo');
  });

  it.each([
    ['post', 'posts'],
    ['comment', 'comments'],
    ['message', 'messages'],
    ['map_location', 'map_locations'],
    ['raite', 'raites'],
    ['plan', 'plans'],
  ])('si falla la carga de %s lo avisa, sin tirar la cola ni confundirlo con lo que ya no existe', async (type, table) => {
    const other = type === 'post' ? 'comment' : 'post';
    mockResults = {
      reports: { data: [report('r1', type, ID1.toUpperCase()), report('r2', other, ID2)], error: null },
      [table]: { data: null, error: { message: 'boom' } },
    };
    const [failed, gone] = await listOpenReports();
    expect(failed).toMatchObject({ targetSummary: undefined, targetLoadFailed: true });
    expect(gone).toMatchObject({ targetSummary: undefined, targetLoadFailed: undefined });
  });

  it('avisa si no se pudo cargar la foto de un plan', async () => {
    const plan = { title: 'Fiesta', place: 'Mi casa', details: '' };
    mockResults = {
      reports: { data: [report('r1', 'plan', ID1), report('r2', 'plan', ID2)], error: null },
      plans: { data: [{ ...plan, id: ID1, photo_path: 'u/a.jpg' }, { ...plan, id: ID2, photo_path: 'u/b.jpg' }], error: null },
    };
    mockSign.mockResolvedValue(new Map([['u/b.jpg', 'https://b']]));
    const [without, withPhoto] = await listOpenReports();
    expect(without).toMatchObject({ targetSummary: 'Fiesta, en Mi casa', targetPhotos: undefined, targetLoadFailed: true });
    expect(withPhoto).toMatchObject({ targetPhotos: [{ path: 'u/b.jpg', url: 'https://b' }], targetLoadFailed: undefined });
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

  it('deleteForumAnswer borra solo esa respuesta y propaga el error', async () => {
    await deleteForumAnswer(ID1);
    expect(mockCalls[0]).toEqual({ table: 'forum_answers', ops: [['delete', []], ['eq', ['id', ID1]]] });
    mockResults = { forum_answers: { data: null, error: { code: '42501' } } };
    await expect(deleteForumAnswer(ID1)).rejects.toEqual({ code: '42501' });
  });

  it('resolveReport propaga errores', async () => {
    mockResults = { reports: { data: null, error: { code: '42501' } } };
    await expect(resolveReport('r1', 'u1', 'reviewed')).rejects.toEqual({ code: '42501' });
  });
});
