import { describe, it, expect, beforeEach, jest } from '@jest/globals';
const mockInsertSingle = jest.fn<(...a: any[]) => Promise<any>>();
const mockRatingInsert = jest.fn<(...a: any[]) => Promise<any>>();
const mockDeleteEq = jest.fn();
const mockDeleteSelect = jest.fn<(...a: any[]) => Promise<any>>();
let mockSelectResult: { data: any; error: any } = { data: [], error: null };
const mockOverlaps = jest.fn();
const mockRange = jest.fn();
const mockInsertRow = jest.fn();

jest.mock('../supabase/client', () => {
  const selectChain: any = {
    order: () => selectChain,
    eq: () => selectChain,
    in: () => selectChain,
    gte: (...a: any[]) => { mockRange('gte', ...a); return selectChain; },
    lte: (...a: any[]) => { mockRange('lte', ...a); return selectChain; },
    limit: () => selectChain,
    overlaps: (...a: any[]) => {
      mockOverlaps(...a);
      return selectChain;
    },
    then: (res: any, rej: any) => Promise.resolve(mockSelectResult).then(res, rej),
  };
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'map_location_ratings') return { insert: mockRatingInsert };
        return {
          select: () => selectChain,
          insert: (...a: any[]) => { mockInsertRow(...a); return { select: () => ({ single: mockInsertSingle }) }; },
          delete: () => ({ eq: (...a: any[]) => { mockDeleteEq(...a); return { select: mockDeleteSelect }; } }),
        };
      },
    },
  };
});
const mockUpload = jest.fn<(...a: any[]) => Promise<string>>();
jest.mock('../imageService', () => ({ uploadImageToSupabase: (...a: any[]) => mockUpload(...a) }));
const mockRemove = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../postImageCleanup', () => ({ removePostImages: (...a: any[]) => mockRemove(...a) }));

import { ObjectionableContentError } from '../../utils/contentFilter';
import { createLocation, getAllLocations, getMapPlaces, getLocationsByType, getFriendsLocations } from '../mapService';

const row = {
  id: 'loc-1',
  created_by: 'u1',
  title: 'Cafe',
  description: 'rico',
  latitude: 32.5,
  longitude: -117,
  types: ['favoritos'],
  image_urls: ['http://img/1.jpg'],
  created_at: '2026-10-24T00:00:00Z',
  map_location_ratings: [{ user_id: 'u1', stars: 4 }],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockSelectResult = { data: [row], error: null };
});

describe('mapService', () => {
  it('mapea filas de Supabase a MapLocation', async () => {
    const [loc] = await getAllLocations();
    expect(loc).toMatchObject({
      id: 'loc-1',
      locationId: 'loc-1',
      geoPoint: { latitude: 32.5, longitude: -117 },
      type: ['favoritos'],
      imageUrl: 'http://img/1.jpg',
      createdBy: 'u1',
      rating: [{ userId: 'u1', stars: 4 }],
    });
  });

  it('propaga errores de la consulta', async () => {
    mockSelectResult = { data: null, error: new Error('rls') };
    await expect(getAllLocations()).rejects.toThrow('rls');
  });

  it('filtra por tipos con overlaps y regresa vacío sin tipos', async () => {
    await getLocationsByType(['favoritos']);
    expect(mockOverlaps).toHaveBeenCalledWith('types', ['favoritos']);
    expect(await getLocationsByType([])).toEqual([]);
  });

  it('getFriendsLocations regresa vacío sin amigos', async () => {
    expect(await getFriendsLocations('u1', [])).toEqual([]);
  });

  it('createLocation inserta el lugar y la calificación del autor', async () => {
    mockInsertSingle.mockResolvedValue({ data: { id: 'new-id' }, error: null });
    mockRatingInsert.mockResolvedValue({ error: null });
    const id = await createLocation('u1', {
      title: ' Cafe ',
      description: ' rico ',
      coords: { latitude: 1, longitude: 2 },
      types: ['favoritos'],
      rating: 5,
    });
    expect(id).toBe('new-id');
    expect(mockRatingInsert).toHaveBeenCalledWith({ location_id: 'new-id', user_id: 'u1', stars: 5 });
  });

  it('createLocation borra el lugar si falla la calificación', async () => {
    mockInsertSingle.mockResolvedValue({ data: { id: 'new-id' }, error: null });
    mockRatingInsert.mockResolvedValue({ error: new Error('boom') });
    mockDeleteSelect.mockResolvedValue({ data: [{ image_urls: [] }], error: null });
    await expect(
      createLocation('u1', { title: 'a', description: '', coords: { latitude: 1, longitude: 2 }, types: [], rating: 3 })
    ).rejects.toThrow('boom');
    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'new-id');
  });
});

describe('createLocation: fotos huérfanas', () => {
  const input = {
    title: 'Cafe', description: 'rico', coords: { latitude: 1, longitude: 2 }, types: ['other'], rating: 5,
    images: ['file:///a.jpg', 'file:///b.jpg'],
  };
  const urls = ['http://img/a.jpg', 'http://img/b.jpg'];
  beforeEach(() => {
    mockUpload.mockReset();
    mockUpload.mockResolvedValueOnce(urls[0]).mockResolvedValueOnce(urls[1]);
    mockInsertSingle.mockResolvedValue({ data: { id: 'n' }, error: null });
    mockRatingInsert.mockResolvedValue({ error: null });
    mockDeleteSelect.mockResolvedValue({ data: [{ image_urls: urls }], error: null });
  });

  it('si todo sale bien no borra nada', async () => {
    await createLocation('u1', input);
    expect(mockInsertRow).toHaveBeenCalledWith(expect.objectContaining({ image_urls: urls }));
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('borra las fotos si la base rechaza el lugar', async () => {
    const error = { code: '42501', message: 'rls' };
    mockInsertSingle.mockResolvedValue({ data: null, error, status: 403 });
    await expect(createLocation('u1', input)).rejects.toBe(error);
    expect(mockRemove).toHaveBeenCalledWith('u1', urls);
  });

  it('borra las fotos y lanza ObjectionableContentError si el filtro del servidor lo rechaza', async () => {
    mockInsertSingle.mockResolvedValue({ data: null, error: { code: 'P0001', hint: 'objectionable_content' }, status: 400 });
    await expect(createLocation('u1', input)).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockRemove).toHaveBeenCalledWith('u1', urls);
  });

  it('fallo de red: no borra las fotos', async () => {
    const error = { code: '', message: 'TypeError: Network request failed' };
    mockInsertSingle.mockResolvedValue({ data: null, error, status: 0 });
    await expect(createLocation('u1', input)).rejects.toBe(error);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('borra las fotos si falla la calificación y el lugar se borró', async () => {
    mockRatingInsert.mockResolvedValue({ error: new Error('boom') });
    await expect(createLocation('u1', input)).rejects.toThrow('boom');
    expect(mockRemove).toHaveBeenCalledWith('u1', urls);
  });

  it.each([
    ['el delete falla', { data: null, error: { code: '', message: 'red' } }],
    ['el delete no devuelve la fila', { data: [], error: null }],
  ])('falla la calificación y %s: no borra las fotos', async (_n, result) => {
    mockRatingInsert.mockResolvedValue({ error: new Error('boom') });
    mockDeleteSelect.mockResolvedValue(result);
    await expect(createLocation('u1', input)).rejects.toThrow('boom');
    expect(mockRemove).not.toHaveBeenCalled();
  });

  describe('reintento de un lugar que sí había llegado', () => {
    const duplicated = { code: '23505', message: 'duplicate key' };
    beforeEach(() => {
      mockInsertSingle.mockResolvedValue({ data: null, error: duplicated, status: 409 });
    });

    it('lo da por guardado, borra las fotos que sobran y completa la calificación', async () => {
      await expect(createLocation('u1', { ...input, id: 'mio' })).resolves.toBe('mio');
      expect(mockInsertRow).toHaveBeenCalledWith(expect.objectContaining({ id: 'mio' }));
      expect(mockRemove.mock.calls).toEqual([['u1', urls]]);
      expect(mockRatingInsert).toHaveBeenCalledWith({ location_id: 'mio', user_id: 'u1', stars: 5 });
      expect(mockDeleteEq).not.toHaveBeenCalled();
    });

    it('si la calificación también había llegado, no borra el lugar', async () => {
      mockRatingInsert.mockResolvedValue({ error: duplicated });
      await expect(createLocation('u1', { ...input, id: 'mio' })).resolves.toBe('mio');
      expect(mockDeleteEq).not.toHaveBeenCalled();
    });

    it('si falla la calificación, borra el lugar con las fotos que tenía guardadas', async () => {
      mockRatingInsert.mockResolvedValue({ error: new Error('boom') });
      mockDeleteSelect.mockResolvedValue({ data: [{ image_urls: ['http://img/vieja.jpg'] }], error: null });
      await expect(createLocation('u1', { ...input, id: 'mio' })).rejects.toThrow('boom');
      expect(mockDeleteEq).toHaveBeenCalledWith('id', 'mio');
      expect(mockRemove).toHaveBeenLastCalledWith('u1', ['http://img/vieja.jpg']);
    });

    it('sin id propio, un duplicado sigue siendo un error', async () => {
      await expect(createLocation('u1', input)).rejects.toBe(duplicated);
    });
  });

  it('si falla una subida, espera a las demás, borra las que subieron y no inserta', async () => {
    let finishSecond: (url: string) => void = () => {};
    mockUpload.mockReset();
    mockUpload
      .mockRejectedValueOnce(new Error('upload'))
      .mockImplementationOnce(() => new Promise((resolve) => { finishSecond = resolve; }));
    const result = expect(createLocation('u1', input)).rejects.toThrow('upload');
    await new Promise<void>((resolve) => setImmediate(() => resolve()));
    expect(mockRemove).not.toHaveBeenCalled();
    finishSecond(urls[1]);
    await result;
    expect(mockRemove).toHaveBeenCalledWith('u1', [urls[1]]);
    expect(mockInsertRow).not.toHaveBeenCalled();
  });
});

describe('getMapPlaces', () => {
  it('acota por coordenadas y no repite un lugar que llega por las dos consultas', async () => {
    const places = await getMapPlaces({ latitude: 32.65, longitude: -115.41 }, 30, ['u1']);
    expect(places).toHaveLength(1);
    const columns = mockRange.mock.calls.map((call) => `${call[0]} ${call[1]}`);
    expect(columns).toEqual(['gte latitude', 'lte latitude', 'gte longitude', 'lte longitude']);
    const minLatitude = mockRange.mock.calls[0][2] as number;
    expect(minLatitude).toBeCloseTo(32.65 - 0.2695, 3);
  });

  it('sin centro no acota', async () => {
    await getMapPlaces(null, 30, []);
    expect(mockRange).not.toHaveBeenCalled();
  });

  it('trae autor y visibilidad', async () => {
    mockSelectResult = {
      data: [{ ...row, visibility: 'friends', author: { name: 'Lucía', photo_url: null, university: 'CETYS' } }],
      error: null,
    };
    const [place] = await getMapPlaces(null, 30, []);
    expect(place).toMatchObject({ visibility: 'friends', author: { name: 'Lucía', university: 'CETYS' } });
  });
});

describe('visibilidad al crear', () => {
  const input = { title: 'Cafe', description: 'rico', coords: { latitude: 1, longitude: 2 }, types: ['other'], rating: 5 };
  beforeEach(() => {
    mockInsertSingle.mockResolvedValue({ data: { id: 'n' }, error: null });
    mockRatingInsert.mockResolvedValue({ error: null });
  });

  it('guarda descripción y visibilidad elegida; por defecto, comunidad', async () => {
    await createLocation('u1', { ...input, visibility: 'friends' });
    expect(mockInsertRow).toHaveBeenLastCalledWith(expect.objectContaining({ description: 'rico', visibility: 'friends' }));
    await createLocation('u1', input);
    expect(mockInsertRow).toHaveBeenLastCalledWith(expect.objectContaining({ visibility: 'community' }));
  });
});

describe('mapService: filtro de contenido', () => {
  const base = { coords: { latitude: 1, longitude: 2 }, types: ['favoritos'], rating: 5 };

  it('createLocation rechaza título ofensivo y no inserta', async () => {
    await expect(createLocation('u1', { ...base, title: 'Bar de putos', description: '' })).rejects.toBeInstanceOf(
      ObjectionableContentError
    );
    expect(mockInsertSingle).not.toHaveBeenCalled();
  });

  it('createLocation rechaza descripción ofensiva y no inserta', async () => {
    await expect(createLocation('u1', { ...base, title: 'Cafe', description: 'dueño pendejo' })).rejects.toThrow(
      'Tu texto contiene lenguaje ofensivo'
    );
    expect(mockInsertSingle).not.toHaveBeenCalled();
  });
});
