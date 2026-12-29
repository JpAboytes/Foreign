import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// Cada consulta queda registrada con sus llamadas; los resultados salen de `mockResults` en orden.
type Call = [string, ...any[]];
const mockLog: Call[] = [];
const mockResults: { data?: any; error?: any }[] = [];

jest.mock('../supabase/client', () => {
  const next = () => Promise.resolve({ data: null, error: null, ...mockResults.shift() });
  const chain: any = new Proxy({}, {
    get: (_t, method: string) =>
      method === 'then'
        ? (res: any, rej: any) => next().then(res, rej)
        : (...args: any[]) => {
            mockLog.push([method, ...args]);
            return chain;
          },
  });
  const call = (name: string) => (...args: any[]) => {
    mockLog.push([name, ...args]);
    return next();
  };
  return {
    supabase: {
      from: (table: string) => {
        mockLog.push(['from', table]);
        return chain;
      },
      rpc: call('rpc'),
      storage: { from: () => ({ createSignedUrls: call('sign'), remove: call('removePhotos') }) },
    },
  };
});
const mockUpload = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../imageService', () => ({ uploadPrivateImage: (...a: any[]) => mockUpload(...a) }));
const mockTrack = jest.fn();
jest.mock('../analyticsService', () => ({ track: (...a: any[]) => mockTrack(...a) }));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockUuid}` }));

import { ObjectionableContentError } from '../../utils/contentFilter';
import { confirmAdult, hasConfirmedAdult } from '../adultConfirmationService';
import {
  createListing,
  deleteListing,
  getListing,
  getRoommateMatches,
  HousingRuleError,
  listListings,
  PhotoUploadError,
  updateListing,
  type ListingInput,
} from '../housingService';

const row = {
  id: 'l1', owner_id: 'u1', kind: 'room', campus_id: 'c1', zone: 'Otay', price_mxn: 4500,
  available_from: '2027-01-10', min_stay_months: 6, services: ['water'], furnished: true,
  living_preference: null, description: '', photo_paths: ['u1/a.jpg', 'u1/b.jpg'], status: 'active',
  expires_at: '2027-01-22T00:00:00Z', hidden_at: null, created_at: '2026-12-23T00:00:00Z',
  campus: { short_name: 'CETYS', campus: 'Tijuana' },
  owner: { id: 'u1', name: 'Mariana', photo_url: null, origin_state: 'Sonora', campus: null },
};
const input: ListingInput = {
  kind: 'room', campusId: 'c1', zone: ' Otay ', priceMxn: 4500, availableFrom: '2027-01-10', minStayMonths: 6,
  services: ['water'], furnished: true, livingPreference: null, description: 'Tranquilo', photos: [],
};
const calls = (name: string) => mockLog.filter(([method]) => method === name).map(([, ...args]) => args);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockLog.length = 0;
  mockResults.length = 0;
  mockUuid = 0;
  mockUpload.mockResolvedValue(undefined);
});

describe('leer', () => {
  it('la lista pide solo anuncios vigentes y visibles, con los filtros', async () => {
    mockResults.push({ data: [row] }, { data: [{ path: 'u1/a.jpg', signedUrl: 'https://f/a' }] });
    const [listing] = await listListings({
      campusId: 'c1', kind: 'room', maxPriceMxn: 5000, availableBy: '2027-01-15',
    });
    expect(calls('eq')).toEqual([['campus_id', 'c1'], ['status', 'active'], ['kind', 'room']]);
    expect(calls('is')).toEqual([['hidden_at', null]]);
    expect(calls('gt')[0][0]).toBe('expires_at');
    expect(calls('lte')).toEqual([['price_mxn', 5000], ['available_from', '2027-01-15']]);
    expect(calls('sign')[0][0]).toEqual(['u1/a.jpg']); // solo la portada
    expect(listing).toMatchObject({
      campusLabel: 'CETYS Tijuana', isHidden: false, owner: { name: 'Mariana', originState: 'Sonora' },
      photos: [{ path: 'u1/a.jpg', url: 'https://f/a' }, { path: 'u1/b.jpg', url: undefined }],
    });
  });
  it('sin permiso para firmar las fotos, el anuncio se muestra igual', async () => {
    mockResults.push({ data: row }, { error: { message: 'x' } });
    expect((await getListing('l1'))?.photos[0]).toEqual({ path: 'u1/a.jpg', url: undefined });
  });
  it('un anuncio que ya no se puede ver es null', async () => {
    expect(await getListing('l1')).toBeNull();
  });
  it('la compatibilidad falta si uno no contestó', async () => {
    mockResults.push({ data: [{ listing_id: 'l1', level: 'medium', matches: ['noise'], similar_habits: [], clashes: ['pets'] }] });
    const matches = await getRoommateMatches(['l1', 'l2']);
    expect(matches.get('l1')).toEqual({ level: 'medium', matches: ['noise'], similar: [], clashes: ['pets'] });
    expect(matches.has('l2')).toBe(false);
  });
});

describe('publicar', () => {
  it('sube las fotos a la carpeta propia y no manda los campos que pone la base', async () => {
    mockResults.push({ data: { id: 'l9' } });
    expect(await createListing('u1', { ...input, photos: [{ uri: 'file://1' }, { uri: 'file://2' }] })).toBe('l9');
    const [sent] = calls('insert')[0];
    expect(sent).toMatchObject({ zone: 'Otay', photo_paths: ['u1/id1.jpg', 'u1/id2.jpg'] });
    for (const key of ['owner_id', 'expires_at', 'hidden_at', 'created_at']) expect(sent).not.toHaveProperty(key);
    expect(mockTrack).toHaveBeenCalledWith('housing_listing_created');
  });
  it('si falla una foto dice cuál, borra las demás y no publica', async () => {
    mockUpload.mockRejectedValueOnce(new Error('red'));
    const error = await createListing('u1', { ...input, photos: [{ uri: 'file://1' }, { uri: 'file://2' }] }).catch((e) => e);
    expect(error).toBeInstanceOf(PhotoUploadError);
    expect(error.failedUris).toEqual(['file://1']);
    expect(calls('removePhotos')).toEqual([[['u1/id2.jpg']]]);
    expect(calls('insert')).toEqual([]);
  });
  it.each(['listing_limit', 'adult_confirmation_required'])('reconoce la regla %s y limpia las fotos', async (hint) => {
    mockResults.push({ error: { code: 'P0001', hint, message: 'No se puede' } });
    const error = await createListing('u1', { ...input, photos: [{ uri: 'file://1' }] }).catch((e) => e);
    expect(error).toBeInstanceOf(HousingRuleError);
    expect(error).toMatchObject({ rule: hint, message: 'No se puede' });
    expect(calls('removePhotos')).toEqual([[['u1/id1.jpg']]]);
    expect(mockTrack).not.toHaveBeenCalled();
  });
  it('el lenguaje ofensivo se rechaza antes de subir fotos, y también si lo detecta la base', async () => {
    await expect(createListing('u1', { ...input, description: 'pendejo', photos: [{ uri: 'file://1' }] }))
      .rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockUpload).not.toHaveBeenCalled();
    mockResults.push({ error: { code: 'P0001', hint: 'objectionable_content', message: 'x' } });
    await expect(createListing('u1', input)).rejects.toBeInstanceOf(ObjectionableContentError);
  });
});

describe('reintentar con el id creado en el teléfono', () => {
  const photos = [{ uri: 'file://1' }];
  const send = () => createListing('u1', { ...input, photos }, 'l7');

  it('manda el id; sin él no lo manda ni comprueba nada tras un error', async () => {
    mockResults.push({ data: { id: 'l7' } });
    await expect(send()).resolves.toBe('l7');
    expect(calls('insert')[0][0]).toMatchObject({ id: 'l7' });
    mockLog.length = 0;
    mockResults.push({ error: { code: '23505', message: 'x' } });
    await expect(createListing('u1', input)).rejects.toMatchObject({ code: '23505' });
    expect(calls('insert')[0][0]).not.toHaveProperty('id');
    expect(calls('maybeSingle')).toEqual([]);
  });

  it.each([
    ['23505', { code: '23505', message: 'x' }],
    ['el tope de activas', { code: 'P0001', hint: 'listing_limit', message: 'x' }],
  ])('con %s y el anuncio ya guardado lo da por publicado y descarta solo las fotos nuevas', async (_name, error) => {
    mockResults.push({ error }, { data: { id: 'l7', photo_paths: ['u1/anterior.jpg'] } });
    await expect(send()).resolves.toBe('l7');
    expect(calls('eq')).toEqual([['id', 'l7'], ['owner_id', 'u1']]);
    expect(calls('removePhotos')).toEqual([[['u1/id1.jpg']]]);
    expect(mockTrack.mock.calls).toEqual([['housing_listing_created']]);
  });

  it('si se perdió la respuesta de este mismo intento, no borra las fotos del anuncio', async () => {
    mockResults.push({ error: { code: '', message: 'red' } }, { data: { id: 'l7', photo_paths: ['u1/id1.jpg'] } });
    await expect(send()).resolves.toBe('l7');
    expect(calls('removePhotos')).toEqual([]);
  });

  it('el tope real sigue siendo error y descarta las fotos', async () => {
    mockResults.push({ error: { code: 'P0001', hint: 'listing_limit', message: 'x' } }, { data: null });
    await expect(send()).rejects.toMatchObject({ rule: 'listing_limit' });
    expect(calls('removePhotos')).toEqual([[['u1/id1.jpg']]]);
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it('si tampoco se puede comprobar, conserva el error original y no borra fotos', async () => {
    mockResults.push({ error: { code: '', message: 'sin red' } }, { error: { code: '', message: 'otra' } });
    await expect(send()).rejects.toMatchObject({ message: 'sin red' });
    expect(calls('removePhotos')).toEqual([]);
  });
});

describe('editar y borrar', () => {
  const listing = { id: 'l1', photos: [{ path: 'u1/a.jpg' }, { path: 'u1/b.jpg' }] };
  it('conserva el orden y borra las fotos quitadas hasta que se guardó', async () => {
    mockResults.push({ data: { id: 'l1' } });
    await updateListing('u1', listing, { ...input, photos: [{ uri: 'file://1' }, { path: 'u1/b.jpg' }] });
    expect(calls('update')[0][0].photo_paths).toEqual(['u1/id1.jpg', 'u1/b.jpg']);
    expect(calls('removePhotos')).toEqual([[['u1/a.jpg']]]);
    expect(mockLog.findIndex(([m]) => m === 'update')).toBeLessThan(mockLog.findIndex(([m]) => m === 'removePhotos'));
  });
  it('si la base lo rechaza, conserva las fotos anteriores y borra las nuevas', async () => {
    mockResults.push({ error: { code: '42501', message: 'x' } });
    await expect(updateListing('u1', listing, { ...input, photos: [{ uri: 'file://1' }] })).rejects.toBeDefined();
    expect(calls('removePhotos')).toEqual([[['u1/id1.jpg']]]);
  });
  it('sin respuesta de la base no borra fotos: pudo haberse guardado', async () => {
    mockResults.push({ error: { code: '', message: 'red' } });
    await expect(updateListing('u1', listing, { ...input, photos: [{ uri: 'file://1' }] })).rejects.toBeDefined();
    expect(calls('removePhotos')).toEqual([]);
  });
  it('borra las fotos antes que el anuncio', async () => {
    mockResults.push({ data: { photo_paths: ['u1/a.jpg'] } });
    await deleteListing('l1');
    const order = mockLog.map(([m]) => m).filter((m) => m === 'removePhotos' || m === 'delete');
    expect(order).toEqual(['removePhotos', 'delete']);
  });
  it('si no se borran las fotos, no borra el anuncio', async () => {
    mockResults.push({ data: { photo_paths: ['u1/a.jpg'] } }, { error: { message: 'red' } });
    await expect(deleteListing('l1')).rejects.toEqual({ message: 'red' });
    expect(calls('delete')).toEqual([]);
  });
});

describe('confirmación de 18+', () => {
  it('no manda usuario ni fecha, y repetirla no falla', async () => {
    mockResults.push({ error: { code: '23505' } });
    await expect(confirmAdult()).resolves.toBeUndefined();
    expect(calls('insert')).toEqual([[{}]]);
  });
  it('sin fila no está confirmada; un error no se toma como «no»', async () => {
    expect(await hasConfirmedAdult('u1')).toBe(false);
    mockResults.push({ data: { user_id: 'u1' } });
    expect(await hasConfirmedAdult('u1')).toBe(true);
    mockResults.push({ error: { message: 'red' } });
    await expect(hasConfirmedAdult('u1')).rejects.toEqual({ message: 'red' });
  });
});
