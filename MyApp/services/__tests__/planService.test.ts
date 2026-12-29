import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any };
const mockCalls: { table: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();

const mockSign = jest.fn<(paths: string[]) => Promise<any>>();
const mockRemove = jest.fn<(paths: string[]) => Promise<any>>();
const mockUpload = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../imageService', () => ({ uploadPrivateImage: (...a: any[]) => mockUpload(...a) }));
jest.mock('../monitoring', () => ({ logError: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'nueva' }));

jest.mock('../supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrls: (paths: string[]) => mockSign(paths),
        remove: (paths: string[]) => mockRemove(paths),
      }),
    },
    rpc: (...a: any[]) => mockRpc(...a),
    from: (table: string) => {
      const rec = { table, args: [] as any[][] };
      mockCalls.push(rec);
      const chain: any = new Proxy({}, {
        get: (_t, prop: string) =>
          prop === 'then'
            ? (res: any, rej: any) => Promise.resolve(mockResult).then(res, rej)
            : (...a: any[]) => { rec.args.push([prop, ...a]); return chain; },
      });
      return chain;
    },
  },
}));

import {
  deletePlan, findPublishedPlan, getPlan, joinPlan, listMyPlans, listUpcomingPlans, PlanError, publishPlan, updatePlan, type PlanInput,
} from '../planService';
import { ObjectionableContentError } from '../../utils/contentFilter';

const attendee = (id: string, status = 'going', joined = '2027-01-01T00:00:00Z') => ({
  user_id: id, status, joined_at: joined, person: { name: `Persona ${id}`, photo_url: null },
});
const row = (extra: object = {}) => ({
  id: 'p1', organizer_id: 'org', campus_id: 'c1', title: 'Tacos', category: 'food', place: 'Centro',
  starts_at: '2027-01-11T04:00:00Z', starts_tz: 'America/Tijuana', details: '', capacity: 8, attendee_count: 4,
  visibility: 'campus', status: 'active', organizer: { name: 'Sofía O.', photo_url: null }, attendees: [], ...extra,
});
const input: PlanInput = {
  title: 'Tacos', category: 'food', place: 'Centro', startsAt: new Date('2027-01-11T04:00:00Z'),
  startsTz: 'America/Tijuana', capacity: 8, visibility: 'campus', details: '', photo: null,
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  mockResult = { data: null, error: null };
  mockRemove.mockResolvedValue({ error: null });
});

describe('listas', () => {
  it('pide los activos que no han empezado, por hora', async () => {
    mockResult.data = [row()];
    const [plan] = await listUpcomingPlans('yo', 'c1');
    expect(plan).toMatchObject({ id: 'p1', organizer: { id: 'org', name: 'Sofía O.' }, myStatus: null, people: [] });
    const { args } = mockCalls[0];
    expect(args).toContainEqual(['eq', 'status', 'active']);
    expect(args).toContainEqual(['order', 'starts_at', { ascending: true }]);
    expect(args.find(([name]) => name === 'gt')?.[1]).toBe('starts_at');
  });

  it('un admin no ve entre los suyos los ajenos que tienen un reporte', async () => {
    mockResult.data = [
      row({ id: 'mio' }),
      row({ id: 'otro', campus_id: 'c2' }),
      row({ id: 'voy', campus_id: 'c2', attendees: [attendee('yo')] }),
      row({ id: 'amigos', campus_id: 'c2', visibility: 'friends', attendees: [attendee('org')] }),
      row({ id: 'ajeno', visibility: 'friends' }),
    ];
    expect((await listUpcomingPlans('yo', 'c1')).map((plan) => plan.id)).toEqual(['mio', 'voy', 'amigos']);
  });

  it('en los míos solo pide donde voy', async () => {
    mockResult.data = [];
    await listMyPlans('yo');
    expect(mockCalls[0].args).toContainEqual(['eq', 'mine.user_id', 'yo']);
    expect(mockCalls[0].args).toContainEqual(['eq', 'mine.status', 'going']);
  });
});

describe('getPlan', () => {
  it('ordena organizador, yo y los demás por llegada, y deja fuera a quien ya no va', async () => {
    mockResult.data = row({
      attendees: [
        attendee('b', 'going', '2027-01-03T00:00:00Z'), attendee('se-fue', 'left'), attendee('yo', 'going', '2027-01-04T00:00:00Z'),
        attendee('a', 'going', '2027-01-02T00:00:00Z'), attendee('org'),
      ],
    });
    const plan = await getPlan('p1', 'yo');
    expect(plan?.people.map((person) => person.id)).toEqual(['org', 'yo', 'a', 'b']);
    expect(plan?.myStatus).toBe('going');
  });

  it('distingue un plan que ya no está de una falla', async () => {
    expect(await getPlan('p1', 'yo')).toBeNull();
    mockResult = { data: null, error: new Error('sin red') };
    await expect(getPlan('p1', 'yo')).rejects.toThrow('sin red');
  });
});

describe('operaciones', () => {
  it('publica y devuelve el id', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'ok', id: 'nuevo' }, error: null });
    expect(await publishPlan('yo', input)).toBe('nuevo');
    expect(mockRpc).toHaveBeenCalledWith('publish_plan', expect.objectContaining({
      p_starts_at: '2027-01-11T04:00:00.000Z', p_starts_tz: 'America/Tijuana', p_visibility: 'campus',
    }));
  });

  it('convierte el rechazo del servidor en PlanError', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'too_many_active' }, error: null });
    await expect(publishPlan('yo', input)).rejects.toMatchObject({ status: 'too_many_active' });
    mockRpc.mockResolvedValue({ data: { status: 'capacity_too_low' }, error: null });
    await expect(updatePlan('yo', { id: 'p1' }, input)).rejects.toBeInstanceOf(PlanError);
  });

  it('encuentra el plan que sí llegó aunque la base haya juntado los espacios', async () => {
    mockResult.data = [{ id: 'otro', title: 'Tacos', place: 'Norte' }, { id: 'p1', title: 'Tacos al pastor', place: 'Centro' }];
    await expect(findPublishedPlan('yo', { ...input, title: 'Tacos  al pastor' })).resolves.toBe('p1');
    await expect(findPublishedPlan('yo', { ...input, title: 'Sushi' })).resolves.toBeNull();
    expect(mockCalls[0].args).toEqual(expect.arrayContaining([
      ['eq', 'organizer_id', 'yo'], ['eq', 'status', 'active'], ['eq', 'starts_at', '2027-01-11T04:00:00.000Z'],
    ]));
  });

  it('si no pudo buscar el plan lo dice, para no publicarlo a ciegas', async () => {
    mockResult = { data: null, error: { message: 'sin red' } };
    await expect(findPublishedPlan('yo', input)).rejects.toEqual({ message: 'sin red' });
  });

  it('traduce el filtro de contenido de la base', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'P0001', hint: 'objectionable_content' } });
    await expect(publishPlan('yo', input)).rejects.toBeInstanceOf(ObjectionableContentError);
  });

  it('solo acepta ir con alguien bloqueado si se pide', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'ok' }, error: null });
    await joinPlan('p1');
    await joinPlan('p1', true);
    expect(mockRpc.mock.calls.map(([, args]) => args.p_accept_blocked)).toEqual([false, true]);
  });

  it('el borrado del admin avisa si falla', async () => {
    mockResult = { data: null, error: new Error('sin permiso') };
    await expect(deletePlan('p1')).rejects.toThrow('sin permiso');
  });
});

describe('foto', () => {
  const vieja = 'yo/vieja.jpg';
  const withNew = { ...input, photo: { uri: 'file://foto' } };

  it('trae el enlace temporal, y sin él usa la ilustración en vez de fallar', async () => {
    mockResult.data = [row({ photo_path: vieja }), row({ id: 'p2' })];
    mockSign.mockResolvedValue({ data: [{ path: vieja, signedUrl: 'https://firmada' }], error: null });
    const plans = await listMyPlans('yo');
    expect(mockSign).toHaveBeenCalledWith([vieja]);
    expect(plans.map((plan) => plan.photo)).toEqual([{ path: vieja, url: 'https://firmada' }, undefined]);

    mockSign.mockResolvedValue({ data: null, error: new Error('sin red') });
    expect((await listMyPlans('yo'))[0].photo).toEqual({ path: vieja, url: undefined });
  });

  it('se sube antes de publicar y se borra si el servidor rechaza el plan', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'ok', id: 'p1' }, error: null });
    await publishPlan('yo', withNew);
    expect(mockUpload).toHaveBeenCalledWith('file://foto', 'plan-photos', 'yo/nueva.jpg', expect.anything());
    expect(mockRpc.mock.calls[0][1].p_photo_path).toBe('yo/nueva.jpg');
    expect(mockRemove).not.toHaveBeenCalled();

    mockRpc.mockResolvedValue({ data: { status: 'past_time' }, error: null });
    await expect(publishPlan('yo', withNew)).rejects.toBeInstanceOf(PlanError);
    expect(mockRemove).toHaveBeenCalledWith(['yo/nueva.jpg']);
  });

  it('si no hubo respuesta no se borra: el plan pudo quedar publicado', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '', message: 'Network request failed' } });
    await expect(publishPlan('yo', withNew)).rejects.toBeDefined();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('si no se sube, no publica', async () => {
    mockUpload.mockRejectedValue(new Error('sin red'));
    await expect(publishPlan('yo', withNew)).rejects.toMatchObject({ name: 'PhotoUploadError' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ['la deja', { path: vieja }, vieja, []],
    ['la cambia y borra la anterior', { uri: 'file://foto' }, 'yo/nueva.jpg', [[[vieja]]]],
    ['la quita y borra el archivo', null, '', [[[vieja]]]],
  ])('al editar %s', async (_what, photo, sent, removed) => {
    mockRpc.mockResolvedValue({ data: { status: 'ok' }, error: null });
    await updatePlan('yo', { id: 'p1', photo: { path: vieja } }, { ...input, photo });
    expect(mockRpc.mock.calls[0][1].p_photo_path).toBe(sent);
    expect(mockRemove.mock.calls).toEqual(removed);
  });

  it('el admin borra primero la foto y luego el plan', async () => {
    mockResult = { data: { photo_path: vieja }, error: null };
    mockRemove.mockResolvedValue({ error: new Error('sin red') });
    await expect(deletePlan('p1')).rejects.toThrow('sin red');
    expect(mockCalls.some(({ args }) => args.some(([method]) => method === 'delete'))).toBe(false);
  });
});
