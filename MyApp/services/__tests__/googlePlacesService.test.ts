import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';

// fetch es la frontera de red.
const mockFetch = jest.fn<(...a: any[]) => Promise<any>>();

import { GooglePlacesService } from '../googlePlacesService';

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(globalThis, 'fetch').mockImplementation(mockFetch);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const reply = (body?: unknown) => ({ ok: true, status: 200, json: async () => body });

describe('GooglePlacesService.fetchPlaces', () => {
  const svc = new GooglePlacesService({ apiKey: 'K' });

  it('consulta textsearch con radio por defecto y devuelve results', async () => {
    mockFetch.mockResolvedValue(reply({ status: 'OK', results: [{ name: 'Café' }] }));
    const r = await svc.fetchPlaces({ latitude: 19.4, longitude: -99.1, query: 'café & pan' });
    expect(r).toEqual([{ name: 'Café' }]);
    const url = new URL(mockFetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://maps.googleapis.com/maps/api/place/textsearch/json');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      query: 'café & pan',
      location: '19.4,-99.1',
      radius: '2000',
      key: 'K',
    });
  });
  it('usa el radio indicado', async () => {
    mockFetch.mockResolvedValue(reply({ status: 'OK', results: [] }));
    await svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q', radius: 500 });
    expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('radius')).toBe('500');
  });
  it('un error de red se relanza sin la URL ni la clave', async () => {
    mockFetch.mockRejectedValue(new Error('fallo en https://maps.googleapis.com/?key=SECRETA'));
    const svcSecreta = new GooglePlacesService({ apiKey: 'SECRETA' });
    const error = await svcSecreta.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' }).catch((e) => e);
    expect(error.message).toBe('Google Places: error de red');
    expect(error.cause).toBeUndefined();
    expect(console.error).toHaveBeenCalledWith('Error fetching places', error);
  });
  it('HTTP no ok lanza con el código, sin leer el cuerpo ni exponer la clave', async () => {
    const json = jest.fn<() => Promise<unknown>>();
    mockFetch.mockResolvedValue({ ok: false, status: 503, json });
    const svcSecreta = new GooglePlacesService({ apiKey: 'SECRETA' });
    const error = await svcSecreta.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' }).catch((e) => e);
    expect(error.message).toBe('Google Places respondió HTTP 503');
    expect(json).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('Error fetching places', error);
  });
  it('si la respuesta no trae data lanza un error claro', async () => {
    mockFetch.mockResolvedValue(reply(undefined));
    await expect(svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).rejects.toThrow('Google Places respondió sin estado');
  });
  it('ZERO_RESULTS devuelve una lista vacía', async () => {
    mockFetch.mockResolvedValue(reply({ status: 'ZERO_RESULTS', results: [] }));
    expect(await svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).toEqual([]);
  });
  it('REQUEST_DENIED lanza con el mensaje de Google', async () => {
    mockFetch.mockResolvedValue(reply({ status: 'REQUEST_DENIED', error_message: 'API key inválida', results: [] }));
    await expect(svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).rejects.toThrow(
      'Google Places respondió REQUEST_DENIED: API key inválida'
    );
    expect(console.error).toHaveBeenCalled();
  });
  it('OK sin results devuelve una lista vacía', async () => {
    mockFetch.mockResolvedValue(reply({ status: 'OK' }));
    expect(await svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).toEqual([]);
  });
});
