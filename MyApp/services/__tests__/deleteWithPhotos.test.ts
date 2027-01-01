import { describe, it, expect, beforeEach, jest } from '@jest/globals';

/** Filas que existen en la base, por tabla e id. */
let mockRows: Record<string, Record<string, any>> = {};
/** Qué pasa con cada operación, en orden; al acabarse, todo sale bien. */
let mockNetwork: ('ok' | 'sin respuesta' | 'sin red' | 'rechazada')[] = [];
const mockRemove = jest.fn<(paths: string[]) => Promise<any>>();

jest.mock('../supabase/client', () => {
  const run = (table: string, id: string, remove: boolean) => {
    const network = mockNetwork.shift() ?? 'ok';
    const row = mockRows[table]?.[id] ?? null;
    if (remove && (network === 'ok' || network === 'sin respuesta')) delete mockRows[table]?.[id];
    return network === 'ok' ? { data: remove ? null : row, error: null } : { data: null, error: { message: network } };
  };
  return {
    supabase: {
      storage: { from: () => ({ remove: (paths: string[]) => mockRemove(paths) }) },
      from: (table: string) => ({
        select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => run(table, id, false) }) }),
        delete: () => ({ eq: async (_: string, id: string) => run(table, id, true) }),
      }),
    },
  };
});
jest.mock('../imageService', () => ({ uploadImageToSupabase: jest.fn() }));
jest.mock('../analyticsService', () => ({ track: jest.fn() }));
jest.mock('../monitoring', () => ({ logError: jest.fn() }));

import { deletePlace } from '../mapService';
import { deletePost } from '../postService';

const url = (path: string) => `https://x.supabase.co/storage/v1/object/public/post-images/${path}`;

describe.each([
  ['una postal', deletePost, 'posts', { user_id: 'u1', image_url: url('u1/1.jpg') }, ['u1/1.jpg']],
  [
    'un lugar', deletePlace, 'map_locations',
    { created_by: 'u1', image_urls: [url('u1/map/1.jpg'), url('u1/map/2.jpg')] },
    ['u1/map/1.jpg', 'u1/map/2.jpg'],
  ],
] as const)('borrar %s con sus fotos', (_what, remove, table, row, paths) => {
  beforeEach(() => {
    mockRows = { [table]: { x1: row } };
    mockNetwork = [];
    mockRemove.mockReset();
    mockRemove.mockResolvedValue({ data: paths.map(() => ({})), error: null });
  });

  it('borra la fila y después las fotos', async () => {
    await remove('x1');
    expect(mockRows[table]).toEqual({});
    expect(mockRemove.mock.calls).toEqual([[paths]]);
  });

  it('si se pierde la respuesta pero sí se borró, no falla y quita las fotos', async () => {
    mockNetwork = ['ok', 'sin respuesta'];
    await expect(remove('x1')).resolves.toBeUndefined();
    expect(mockRemove.mock.calls).toEqual([[paths]]);
  });

  it('si no se pudo comprobar, avisa, y al reintentar quita las fotos', async () => {
    mockNetwork = ['ok', 'sin respuesta', 'sin red'];
    await expect(remove('x1')).rejects.toEqual({ message: 'sin respuesta' });
    expect(mockRemove).not.toHaveBeenCalled();

    await remove('x1');
    expect(mockRemove.mock.calls).toEqual([[paths]]);

    // Ya no queda nada pendiente de ese intento.
    await remove('x1');
    expect(mockRemove).toHaveBeenCalledTimes(1);
  });

  it('si la base lo rechaza, avisa y no toca las fotos', async () => {
    mockNetwork = ['ok', 'rechazada'];
    await expect(remove('x1')).rejects.toEqual({ message: 'rechazada' });
    expect(mockRows[table]).toEqual({ x1: row });
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('sin red desde el principio no borra nada', async () => {
    mockNetwork = ['sin red'];
    await expect(remove('x1')).rejects.toEqual({ message: 'sin red' });
    expect(mockRows[table]).toEqual({ x1: row });
  });

  it('si ya no existe, termina bien', async () => {
    mockRows = {};
    await expect(remove('x1')).resolves.toBeUndefined();
    expect(mockRemove).not.toHaveBeenCalled();
  });
});
