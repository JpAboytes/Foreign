import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data: any; error: any }> = {};
const mockCalls: { table: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
const mockInvoke = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('../supabase/client', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    functions: { invoke: (...a: any[]) => mockInvoke(...a) },
    from: (table: string) => {
      const rec = { table, args: [] as any[][] };
      mockCalls.push(rec);
      const c: any = new Proxy({}, {
        get: (_t, prop: string) => {
          if (prop === 'then') {
            return (res: any, rej: any) =>
              Promise.resolve(mockResults[table] ?? { data: null, error: null }).then(res, rej);
          }
          return (...a: any[]) => { rec.args.push([prop, ...a]); return c; };
        },
      });
      return c;
    },
  },
}));

import {
  findPublishedRaite, getRaiteDetail, listAvailableRaites, listMyRaites, publishRaite, RaiteError, requestSeat, respondToSeat,
} from '../raiteTripService';
import { confirmUniversityCode, sendUniversityCode } from '../universityService';
import { confirmAdult } from '../adultConfirmationService';
import { ObjectionableContentError } from '../../utils/contentFilter';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const row = (extra: object = {}) => ({
  id: 'r1', driver_id: 'd1', origin: 'Mexicali', destination: 'Hermosillo', departs_at: inDays(2),
  departure_tz: 'America/Tijuana', seats: 3, seats_taken: 1, notes: '', status: 'active', university: 'CETYS',
  driver: { name: 'Diego R.', photo_url: null }, ...extra,
});
const newRaite = {
  origin: 'Mexicali', destination: 'Hermosillo', departsAt: new Date('2027-01-16T00:00:00Z'),
  departureTz: 'America/Tijuana', seats: 3, notes: '',
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
});

describe('listAvailableRaites', () => {
  it('pide solo activos, futuros, de mi universidad y que no manejo yo', async () => {
    mockResults.raites = { data: [row()], error: null };
    const [trip] = await listAvailableRaites('u1', 'CETYS');
    expect(trip).toMatchObject({ id: 'r1', driver: { id: 'd1', name: 'Diego R.' }, seatsTaken: 1 });
    const { args } = mockCalls[0];
    expect(args).toContainEqual(['eq', 'status', 'active']);
    expect(args).toContainEqual(['eq', 'university', 'CETYS']);
    expect(args).toContainEqual(['neq', 'driver_id', 'u1']);
    expect(args).toContainEqual(['order', 'departs_at', { ascending: true }]);
    expect(args.find(([name]) => name === 'gt')?.[1]).toBe('departs_at');
  });
});

describe('listMyRaites', () => {
  it('junta los que manejo y donde voy: primero los próximos, y sin los ocultos por un bloqueo', async () => {
    mockResults.raites = {
      data: [
        { ...row({ id: 'viejo', departs_at: inDays(-3) }), requests: [] },
        { ...row({ id: 'mio', departs_at: inDays(5) }), requests: [{ status: 'pending' }, { status: 'accepted' }] },
      ],
      error: null,
    };
    mockResults.raite_seats = {
      data: [{ status: 'accepted', trip: row({ id: 'voy', departs_at: inDays(1) }) }, { status: 'pending', trip: null }],
      error: null,
    };
    const mine = await listMyRaites('d1');
    expect(mine.map((item) => [item.trip.id, item.seat, item.pendingRequests])).toEqual([
      ['voy', 'accepted', 0],
      ['mio', null, 1],
      ['viejo', null, 0],
    ]);
  });
});

describe('getRaiteDetail', () => {
  const seats = [
    { passenger_id: 'p1', status: 'pending', passenger: { name: 'Ana', photo_url: null } },
    { passenger_id: 'p2', status: 'accepted', passenger: { name: 'Karla', photo_url: null } },
  ];

  it('devuelve null si el raite ya no está', async () => {
    expect(await getRaiteDetail('r1', 'u1')).toBeNull();
  });

  it('da las solicitudes solo a quien maneja', async () => {
    mockResults.raites = { data: row(), error: null };
    mockResults.raite_seats = { data: seats, error: null };
    expect((await getRaiteDetail('r1', 'd1'))?.seats).toHaveLength(2);
    expect(await getRaiteDetail('r1', 'p1')).toMatchObject({ mySeat: 'pending', seats: [] });
  });
});

describe('operaciones', () => {
  it('publica y devuelve el id', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'ok', id: 'r9' }, error: null });
    expect(await publishRaite(newRaite)).toBe('r9');
    expect(mockRpc).toHaveBeenCalledWith('publish_raite', expect.objectContaining({
      p_departs_at: '2027-01-16T00:00:00.000Z', p_departure_tz: 'America/Tijuana', p_seats: 3,
    }));
  });

  it('un rechazo del servidor llega como RaiteError con su motivo', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'full' }, error: null });
    await expect(requestSeat('r1')).rejects.toMatchObject({ status: 'full' });
    await expect(respondToSeat('r1', 'p1', true)).rejects.toBeInstanceOf(RaiteError);
  });

  it('el filtro del servidor llega como contenido no permitido', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'P0001', hint: 'objectionable_content', message: 'x' } });
    await expect(publishRaite(newRaite)).rejects.toBeInstanceOf(ObjectionableContentError);
  });
});

describe('findPublishedRaite', () => {
  const sent = { ...newRaite, origin: 'San  Luis\nRío Colorado', notes: 'Una  maleta\npor persona' };
  const saved = { id: 'r7', origin: 'San Luis Río Colorado', destination: 'Hermosillo', notes: sent.notes };

  it('compara como guarda la base entre mis raites activos con la misma salida', async () => {
    mockResults.raites = { data: [{ ...saved, id: 'otro', notes: 'Una maleta por persona' }, saved], error: null };
    expect(await findPublishedRaite('u1', sent)).toBe('r7');
    const { args } = mockCalls[0];
    expect(args).toContainEqual(['eq', 'driver_id', 'u1']);
    expect(args).toContainEqual(['eq', 'status', 'active']);
    expect(args).toContainEqual(['eq', 'departs_at', '2027-01-16T00:00:00.000Z']);
    expect(args).toContainEqual(['eq', 'departure_tz', 'America/Tijuana']);
    expect(args).toContainEqual(['eq', 'seats', 3]);
  });

  it('devuelve null si ninguno coincide y lanza el error de la consulta', async () => {
    mockResults.raites = { data: [{ ...saved, destination: 'Obregón' }], error: null };
    expect(await findPublishedRaite('u1', sent)).toBeNull();
    mockResults.raites = { data: null, error: new Error('sin red') };
    await expect(findPublishedRaite('u1', sent)).rejects.toThrow('sin red');
  });
});

describe('correo de la universidad', () => {
  it.each([
    [{ status: 'unknown_domain' }, 'unknown_domain'],
    [{ status: 'rate_limited' }, 'rate_limited'],
    [{ status: 'unauthenticated' }, 'unavailable'],
  ])('traduce el rechazo %j', async (body, expected) => {
    mockInvoke.mockResolvedValue({ data: null, error: { context: { json: async () => body } } });
    expect(await sendUniversityCode(' ana@tu-uni.mx ')).toBe(expected);
    expect(mockInvoke).toHaveBeenCalledWith('send-university-code', { body: { email: 'ana@tu-uni.mx' } });
  });

  it('sin respuesta del servidor no está disponible', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('sin red') });
    expect(await sendUniversityCode('ana@tu-uni.mx')).toBe('unavailable');
  });

  it('confirma o dice cuántos intentos quedan', async () => {
    mockRpc.mockResolvedValueOnce({ data: { status: 'ok', university: 'CETYS' }, error: null });
    expect(await confirmUniversityCode('123456')).toEqual({ status: 'ok', university: 'CETYS' });
    mockRpc.mockResolvedValueOnce({ data: { status: 'wrong_code', attempts_left: 3 }, error: null });
    expect(await confirmUniversityCode('000000')).toEqual({ status: 'wrong_code', attemptsLeft: 3 });
  });
});

describe('confirmAdult', () => {
  it('deja a la base decir quién y no falla si ya estaba declarado', async () => {
    mockResults.adult_confirmations = { data: null, error: { code: '23505' } };
    await expect(confirmAdult()).resolves.toBeUndefined();
    expect(mockCalls[0].args[0]).toEqual(['insert', {}]);
    mockResults.adult_confirmations = { data: null, error: { code: '42501' } };
    await expect(confirmAdult()).rejects.toMatchObject({ code: '42501' });
  });
});
