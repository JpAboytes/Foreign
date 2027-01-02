import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data: any; error: any }> = {};
const mockCalls: { table: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
const mockChannelOn = jest.fn<(...a: any[]) => any>();
const mockSubscribe = jest.fn<(...a: any[]) => any>();
const mockChannel = jest.fn<(...a: any[]) => any>();
const mockRemoveChannel = jest.fn<(...a: any[]) => any>();

jest.mock('../supabase/client', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    channel: (...a: any[]) => mockChannel(...a),
    removeChannel: (...a: any[]) => mockRemoveChannel(...a),
    from: (table: string) => {
      const rec = { table, args: [] as any[][] };
      mockCalls.push(rec);
      const c: any = new Proxy({}, {
        get: (_t, prop: string) => {
          if (prop === 'then') return (res: any, rej: any) => Promise.resolve(mockResults[table] ?? { data: null, error: null }).then(res, rej);
          return (...a: any[]) => { rec.args.push([prop, ...a]); return c; };
        },
      });
      return c;
    },
  },
}));

import {
  sendRaiteRequest, cancelRaiteRequest, getRaiteRequest, acceptRaiteRequest,
  getPendingRaitesForMe, subscribeToRaitesForMe, wasRaiteRequestSent,
} from '../raiteService';

const row = {
  requester_id: 'r1', from_lat: 1, from_lng: 2, to_lat: 3, to_lng: 4,
  status: 'pending', accepted_by: null, requester: { name: 'Ana' },
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('cancelRaiteRequest', () => {
  it('borra la solicitud del usuario', async () => {
    mockResults.raite_requests = { data: null, error: null };
    await cancelRaiteRequest('u1');
    expect(mockCalls[0].table).toBe('raite_requests');
    expect(mockCalls[0].args).toEqual([['delete'], ['eq', 'requester_id', 'u1']]);
  });
  it('lanza el error', async () => {
    const err = new Error('x');
    mockResults.raite_requests = { data: null, error: err };
    await expect(cancelRaiteRequest('u1')).rejects.toBe(err);
  });
});

describe('sendRaiteRequest', () => {
  it('cancela la anterior e inserta la nueva con destinatarios', async () => {
    mockResults.raite_requests = { data: null, error: null };
    await sendRaiteRequest('u1', { latitude: 1, longitude: 2 }, { latitude: 3, longitude: 4 }, ['f1', 'f2']);
    expect(mockCalls).toHaveLength(2);
    expect(mockCalls[0].args[0][0]).toBe('delete');
    expect(mockCalls[1].args).toEqual([[
      'insert',
      { requester_id: 'u1', from_lat: 1, from_lng: 2, to_lat: 3, to_lng: 4, recipients: ['f1', 'f2'] },
    ]]);
  });
  it('manda from nulo si no hay origen', async () => {
    mockResults.raite_requests = { data: null, error: null };
    await sendRaiteRequest('u1', null, { latitude: 3, longitude: 4 }, []);
    expect(mockCalls[1].args[0][1]).toMatchObject({ from_lat: null, from_lng: null });
  });
  it('lanza si falla el insert', async () => {
    mockResults.raite_requests = { data: null, error: { message: 'x' } };
    await expect(sendRaiteRequest('u1', null, { latitude: 3, longitude: 4 }, [])).rejects.toEqual({ message: 'x' });
  });
});

describe('wasRaiteRequestSent', () => {
  const to = { latitude: 3, longitude: 4 };

  it('busca la solicitud propia con ese destino y exactamente esos amigos, aceptada o no', async () => {
    mockResults.raite_requests = { data: { requester_id: 'u1' }, error: null };
    expect(await wasRaiteRequestSent('u1', to, ['f1', 'f2'])).toBe(true);
    expect(mockCalls[0].args).toEqual([
      ['select', 'requester_id'],
      ['eq', 'requester_id', 'u1'],
      ['eq', 'to_lat', 3],
      ['eq', 'to_lng', 4],
      ['contains', 'recipients', ['f1', 'f2']],
      ['containedBy', 'recipients', ['f1', 'f2']],
      ['maybeSingle'],
    ]);
  });
  it('false si no está y lanza si no se pudo comprobar', async () => {
    mockResults.raite_requests = { data: null, error: null };
    expect(await wasRaiteRequestSent('u1', to, ['f1'])).toBe(false);
    mockResults.raite_requests = { data: null, error: new Error('x') };
    await expect(wasRaiteRequestSent('u1', to, ['f1'])).rejects.toThrow('x');
  });
});

describe('getRaiteRequest', () => {
  it('mapea la fila a RaiteRequest', async () => {
    mockResults.raite_requests = { data: row, error: null };
    expect(await getRaiteRequest('r1')).toEqual({
      requesterId: 'r1', requesterName: 'Ana', from: { latitude: 1, longitude: 2 },
      to: { latitude: 3, longitude: 4 }, status: 'pending', acceptedBy: null,
    });
    expect(mockCalls[0].args.map((a) => a[0])).toEqual(['select', 'eq', 'maybeSingle']);
    expect(mockCalls[0].args[1]).toEqual(['eq', 'requester_id', 'r1']);
  });
  it('usa "Usuario" sin perfil y from nulo sin coordenadas', async () => {
    mockResults.raite_requests = { data: { ...row, requester: null, from_lat: null, from_lng: null }, error: null };
    expect(await getRaiteRequest('r1')).toMatchObject({ requesterName: 'Usuario', from: null });
  });
  it('devuelve null si no existe y lanza si hay error', async () => {
    mockResults.raite_requests = { data: null, error: null };
    expect(await getRaiteRequest('r1')).toBeNull();
    mockResults.raite_requests = { data: null, error: new Error('x') };
    await expect(getRaiteRequest('r1')).rejects.toThrow('x');
  });
});

describe('acceptRaiteRequest', () => {
  it('llama la RPC accept_raite con p_requester_id', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    await acceptRaiteRequest('r1');
    expect(mockRpc).toHaveBeenCalledWith('accept_raite', { p_requester_id: 'r1' });
  });
  it('lanza el error de la RPC', async () => {
    const err = { message: 'ya aceptada' };
    mockRpc.mockResolvedValue({ data: null, error: err });
    await expect(acceptRaiteRequest('r1')).rejects.toBe(err);
  });
});

describe('getPendingRaitesForMe', () => {
  it('filtra pendientes donde soy destinatario y mapea', async () => {
    mockResults.raite_requests = { data: [row, { ...row, requester_id: 'r2' }], error: null };
    const res = await getPendingRaitesForMe('u1');
    expect(res.map((r) => r.requesterId)).toEqual(['r1', 'r2']);
    expect(mockCalls[0].args.slice(1)).toEqual([['eq', 'status', 'pending'], ['contains', 'recipients', ['u1']]]);
  });
  it('lanza el error', async () => {
    mockResults.raite_requests = { data: null, error: new Error('x') };
    await expect(getPendingRaitesForMe('u1')).rejects.toThrow('x');
  });
});

describe('subscribeToRaitesForMe', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  beforeEach(() => {
    const channel = { on: mockChannelOn, subscribe: mockSubscribe };
    mockChannel.mockReturnValue(channel);
    mockChannelOn.mockReturnValue(channel);
    mockSubscribe.mockReturnValue(channel);
  });

  it('entrega la lista inicial, refresca ante cambios y se desuscribe', async () => {
    mockResults.raite_requests = { data: [row], error: null };
    const cb = jest.fn();
    const off = subscribeToRaitesForMe('u1', cb);
    await flush();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(mockChannelOn.mock.calls[0].slice(0, 2)).toEqual([
      'postgres_changes', { event: '*', schema: 'public', table: 'raite_requests' },
    ]);
    (mockChannelOn.mock.calls[0][2] as any)();
    await flush();
    expect(cb).toHaveBeenCalledTimes(2);
    off();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it('al reconectar vuelve a pedir la lista: Realtime no reenvía lo que llegó sin conexión', async () => {
    mockResults.raite_requests = { data: [], error: null };
    const cb = jest.fn();
    const off = subscribeToRaitesForMe('u1', cb);
    await flush();
    mockResults.raite_requests = { data: [row], error: null };
    (mockSubscribe.mock.calls[0][0] as any)('SUBSCRIBED');
    await flush();
    expect(cb).toHaveBeenLastCalledWith([expect.objectContaining({ requesterId: 'r1' })]);
    off();
  });

  it('dos mapas montados a la vez usan canales distintos', () => {
    mockResults.raite_requests = { data: [], error: null };
    mockChannel.mockClear();
    subscribeToRaitesForMe('u1', jest.fn());
    subscribeToRaitesForMe('u1', jest.fn());
    const [[first], [second]] = mockChannel.mock.calls;
    expect(first).not.toBe(second);
  });

  it('no llama al callback y registra el error si falla la consulta', async () => {
    mockResults.raite_requests = { data: null, error: new Error('x') };
    const cb = jest.fn();
    subscribeToRaitesForMe('u1', cb);
    await flush();
    expect(cb).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });
});
