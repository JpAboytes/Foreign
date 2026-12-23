import { describe, it, expect, beforeEach, jest } from '@jest/globals';
const mockInsertSingle = jest.fn<(...a: any[]) => Promise<any>>();
const mockRatingInsert = jest.fn<(...a: any[]) => Promise<any>>();
const mockDeleteEq = jest.fn<(...a: any[]) => Promise<any>>();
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
          delete: () => ({ eq: mockDeleteEq }),
        };
      },
    },
  };
});
jest.mock('../imageService', () => ({ uploadImageToSupabase: jest.fn() }));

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
    mockDeleteEq.mockResolvedValue({ error: null });
    await expect(
      createLocation('u1', { title: 'a', description: '', coords: { latitude: 1, longitude: 2 }, types: [], rating: 3 })
    ).rejects.toThrow('boom');
    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'new-id');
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
