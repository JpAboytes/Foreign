import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any };
const mockCalls: { table: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('../supabase/client', () => ({
  supabase: {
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
  deletePlan, getPlan, joinPlan, listMyPlans, listUpcomingPlans, PlanError, publishPlan, updatePlan, type PlanInput,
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
  startsTz: 'America/Tijuana', capacity: 8, visibility: 'campus', details: '',
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  mockResult = { data: null, error: null };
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
    expect(await publishPlan(input)).toBe('nuevo');
    expect(mockRpc).toHaveBeenCalledWith('publish_plan', expect.objectContaining({
      p_starts_at: '2027-01-11T04:00:00.000Z', p_starts_tz: 'America/Tijuana', p_visibility: 'campus',
    }));
  });

  it('convierte el rechazo del servidor en PlanError', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'too_many_active' }, error: null });
    await expect(publishPlan(input)).rejects.toMatchObject({ status: 'too_many_active' });
    mockRpc.mockResolvedValue({ data: { status: 'capacity_too_low' }, error: null });
    await expect(updatePlan('p1', input)).rejects.toBeInstanceOf(PlanError);
  });

  it('traduce el filtro de contenido de la base', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'P0001', hint: 'objectionable_content' } });
    await expect(publishPlan(input)).rejects.toBeInstanceOf(ObjectionableContentError);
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
