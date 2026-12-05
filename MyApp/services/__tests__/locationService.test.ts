import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data: any; error: any }> = {};
const mockCalls: { table: string; args: any[][] }[] = [];
const mockReqPerm = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetPos = jest.fn<(...a: any[]) => Promise<any>>();
const mockReverse = jest.fn<(...a: any[]) => Promise<any>>();
const mockGeocode = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: (...a: any[]) => mockReqPerm(...a),
  getCurrentPositionAsync: (...a: any[]) => mockGetPos(...a),
  reverseGeocodeAsync: (...a: any[]) => mockReverse(...a),
  geocodeAsync: (...a: any[]) => mockGeocode(...a),
}));
jest.mock('../supabase/client', () => ({
  supabase: {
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

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  getCurrentLocation, saveUserLocation, getMapLocations, addMapLocation, deleteMapLocation,
  getAddressFromCoordinates, searchLocation, calculateDistance,
} from '../locationService';

const baseRow = {
  id: 'l1', title: 'Tec', description: 'd', latitude: 1, longitude: 2, types: ['university'],
  image_urls: ['a.jpg', 'b.jpg'], created_by: 'u1', created_at: 't', map_location_ratings: [{ stars: 4 }, { stars: 5 }],
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('getCurrentLocation', () => {
  it('devuelve la posición si el permiso fue concedido', async () => {
    const loc = { coords: { latitude: 1, longitude: 2 } };
    mockReqPerm.mockResolvedValue({ status: 'granted' });
    mockGetPos.mockResolvedValue(loc);
    expect(await getCurrentLocation()).toBe(loc);
    expect(mockGetPos).toHaveBeenCalledWith({ accuracy: 3 });
  });
  it('devuelve null si el permiso es denegado', async () => {
    mockReqPerm.mockResolvedValue({ status: 'denied' });
    expect(await getCurrentLocation()).toBeNull();
    expect(mockGetPos).not.toHaveBeenCalled();
  });
  it('devuelve null si falla la lectura', async () => {
    mockReqPerm.mockResolvedValue({ status: 'granted' });
    mockGetPos.mockRejectedValue(new Error('x'));
    expect(await getCurrentLocation()).toBeNull();
  });
});

describe('saveUserLocation', () => {
  it('no persiste y devuelve null (sin tabla en Supabase)', async () => {
    expect(await saveUserLocation('u1', { latitude: 1, longitude: 2 })).toBeNull();
    expect(mockCalls).toHaveLength(0);
  });
});

describe('getMapLocations', () => {
  it('mapea filas, promedia calificaciones y toma la primera imagen', async () => {
    mockResults.map_locations = { data: [baseRow], error: null };
    expect(await getMapLocations()).toEqual([{
      id: 'l1', title: 'Tec', description: 'd', coordinates: { latitude: 1, longitude: 2 },
      type: 'university', rating: 4.5, imageUrl: 'a.jpg', createdBy: 'u1', createdAt: 't',
    }]);
    expect(mockCalls[0].args.map((a) => a[0])).toEqual(['select', 'order']);
  });
  it('tipo desconocido pasa a other y sin calificaciones rating es undefined', async () => {
    mockResults.map_locations = { data: [{ ...baseRow, types: ['bar'], map_location_ratings: [], image_urls: [] }], error: null };
    const [l] = await getMapLocations();
    expect(l.type).toBe('other');
    expect(l.rating).toBeUndefined();
    expect(l.imageUrl).toBeUndefined();
  });
  it('filtra por tipo con contains', async () => {
    mockResults.map_locations = { data: [], error: null };
    await getMapLocations('housing');
    expect(mockCalls[0].args).toContainEqual(['contains', 'types', ['housing']]);
  });
  it('"all" no filtra', async () => {
    mockResults.map_locations = { data: [], error: null };
    await getMapLocations('all');
    expect(mockCalls[0].args.some((a) => a[0] === 'contains')).toBe(false);
  });
  it('devuelve [] si hay error', async () => {
    mockResults.map_locations = { data: null, error: { message: 'x' } };
    expect(await getMapLocations()).toEqual([]);
  });
});

describe('addMapLocation', () => {
  const loc = { title: 'Taquería', coordinates: { latitude: 1, longitude: 2 }, type: 'restaurant' as const };
  it('inserta la ubicación y devuelve el id (sin rating no califica)', async () => {
    mockResults.map_locations = { data: { id: 'new1' }, error: null };
    expect(await addMapLocation(loc, 'u1')).toBe('new1');
    expect(mockCalls).toHaveLength(1);
    expect(mockCalls[0].args[0]).toEqual(['insert', {
      created_by: 'u1', title: 'Taquería', description: '', latitude: 1, longitude: 2, types: ['restaurant'], image_urls: [],
    }]);
  });
  it('guarda imagen y rating redondeado', async () => {
    mockResults.map_locations = { data: { id: 'new1' }, error: null };
    mockResults.map_location_ratings = { data: null, error: null };
    await addMapLocation({ ...loc, imageUrl: 'i.jpg', rating: 3.6 }, 'u1');
    expect(mockCalls[0].args[0][1]).toMatchObject({ image_urls: ['i.jpg'] });
    expect(mockCalls[1]).toEqual({
      table: 'map_location_ratings',
      args: [['insert', { location_id: 'new1', user_id: 'u1', stars: 4 }]],
    });
  });
  it('si falla solo la calificación, aún devuelve el id', async () => {
    mockResults.map_locations = { data: { id: 'new1' }, error: null };
    mockResults.map_location_ratings = { data: null, error: { message: 'x' } };
    expect(await addMapLocation({ ...loc, rating: 5 }, 'u1')).toBe('new1');
    expect(console.error).toHaveBeenCalled();
  });
  it('devuelve null si falla el insert', async () => {
    mockResults.map_locations = { data: null, error: { message: 'x' } };
    expect(await addMapLocation(loc, 'u1')).toBeNull();
  });
});

describe('deleteMapLocation', () => {
  it('devuelve true si borró la fila y deja el permiso a la RLS (sin filtrar por autor)', async () => {
    mockResults.map_locations = { data: [{ id: 'l1' }], error: null };
    expect(await deleteMapLocation('l1')).toBe(true);
    expect(mockCalls[0].args).toEqual([['delete'], ['eq', 'id', 'l1'], ['select', 'id']]);
  });
  it('devuelve false si no se borró nada (sin permisos)', async () => {
    mockResults.map_locations = { data: [], error: null };
    expect(await deleteMapLocation('l1')).toBe(false);
  });
  it('devuelve false si hay error', async () => {
    mockResults.map_locations = { data: null, error: { message: 'x' } };
    expect(await deleteMapLocation('l1')).toBe(false);
  });
});

describe('getAddressFromCoordinates', () => {
  it('une las partes no vacías de la dirección', async () => {
    mockReverse.mockResolvedValue([{ street: 'Reforma', city: 'CDMX', region: null, country: 'México' }]);
    expect(await getAddressFromCoordinates(1, 2)).toBe('Reforma, CDMX, México');
    expect(mockReverse).toHaveBeenCalledWith({ latitude: 1, longitude: 2 });
  });
  it('sin resultados devuelve "Dirección desconocida"', async () => {
    mockReverse.mockResolvedValue([]);
    expect(await getAddressFromCoordinates(1, 2)).toBe('Dirección desconocida');
  });
  it('si falla devuelve el mensaje de error', async () => {
    mockReverse.mockRejectedValue(new Error('x'));
    expect(await getAddressFromCoordinates(1, 2)).toBe('Error al obtener dirección');
  });
});

describe('searchLocation', () => {
  it('devuelve los resultados del geocoding', async () => {
    const r = [{ latitude: 1, longitude: 2 }];
    mockGeocode.mockResolvedValue(r);
    expect(await searchLocation('Tec de Monterrey')).toBe(r);
    expect(mockGeocode).toHaveBeenCalledWith('Tec de Monterrey');
  });
  it('devuelve [] si falla', async () => {
    mockGeocode.mockRejectedValue(new Error('x'));
    expect(await searchLocation('q')).toEqual([]);
  });
});

describe('calculateDistance', () => {
  it('misma coordenada es 0', () => {
    expect(calculateDistance(19.4, -99.1, 19.4, -99.1)).toBe(0);
  });
  it('un grado de latitud son ~111.19 km', () => {
    expect(calculateDistance(0, 0, 1, 0)).toBeCloseTo(111.19, 1);
  });
  it('es simétrica', () => {
    expect(calculateDistance(19.43, -99.13, 25.67, -100.31)).toBeCloseTo(calculateDistance(25.67, -100.31, 19.43, -99.13), 6);
  });
  it('CDMX a Monterrey ronda 700 km', () => {
    const d = calculateDistance(19.4326, -99.1332, 25.6866, -100.3161);
    expect(d).toBeGreaterThan(690);
    expect(d).toBeLessThan(720);
  });
});

describe('addMapLocation: filtro de contenido', () => {
  const loc = { title: 'Taquería', coordinates: { latitude: 1, longitude: 2 }, type: 'restaurant' as const };
  it('rechaza título o descripción ofensivos (lanza, no devuelve null) y no inserta', async () => {
    await expect(addMapLocation({ ...loc, title: 'puta madre' }, 'u1')).rejects.toBeInstanceOf(ObjectionableContentError);
    await expect(addMapLocation({ ...loc, description: 'fuck this' }, 'u1')).rejects.toBeInstanceOf(
      ObjectionableContentError
    );
    expect(mockCalls).toHaveLength(0);
  });
});
