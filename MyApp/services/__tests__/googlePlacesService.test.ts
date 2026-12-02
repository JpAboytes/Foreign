import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// El servicio usa axios (no fetch directo); se mockea axios.get, que es la frontera de red real.
const mockGet = jest.fn<(...a: any[]) => Promise<any>>();
jest.mock('axios', () => ({ __esModule: true, default: { get: (...a: any[]) => mockGet(...a) } }));

import { GooglePlacesService } from '../googlePlacesService';

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GooglePlacesService.fetchPlaces', () => {
  const svc = new GooglePlacesService({ apiKey: 'K' });

  it('consulta textsearch con radio por defecto y devuelve results', async () => {
    mockGet.mockResolvedValue({ data: { results: [{ name: 'Café' }] } });
    const r = await svc.fetchPlaces({ latitude: 19.4, longitude: -99.1, query: 'café' });
    expect(r).toEqual([{ name: 'Café' }]);
    expect(mockGet).toHaveBeenCalledWith('https://maps.googleapis.com/maps/api/place/textsearch/json', {
      params: { query: 'café', location: '19.4,-99.1', radius: 2000, key: 'K' },
    });
  });
  it('usa el radio indicado', async () => {
    mockGet.mockResolvedValue({ data: { results: [] } });
    await svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q', radius: 500 });
    expect(mockGet.mock.calls[0][1]).toMatchObject({ params: { radius: 500 } });
  });
  it('relanza el error de red', async () => {
    const err = new Error('network');
    mockGet.mockRejectedValue(err);
    await expect(svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).rejects.toBe(err);
    expect(console.error).toHaveBeenCalled();
  });
  it('si la respuesta no trae data lanza (TypeError)', async () => {
    mockGet.mockResolvedValue({});
    await expect(svc.fetchPlaces({ latitude: 1, longitude: 2, query: 'q' })).rejects.toBeInstanceOf(TypeError);
  });
});
