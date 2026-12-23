import { logError } from './monitoring';
export class GooglePlacesService {
  private apiKey: string;

  constructor(options: { apiKey: string }) {
    this.apiKey = options.apiKey;
  }

  async fetchPlaces(params: { latitude: number; longitude: number; query: string; radius?: number; }) {
    const { latitude, longitude, query, radius = 2000 } = params;
    try {
      const search = new URLSearchParams({
        query,
        location: `${latitude},${longitude}`,
        radius: String(radius),
        key: this.apiKey,
      });
      let response: Response;
      try {
        response = await fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?${search.toString()}`);
      } catch {
        // El error nativo puede incluir la URL, que lleva la clave de API: no se propaga.
        throw new Error('Google Places: error de red');
      }
      if (!response.ok) {
        throw new Error(`Google Places respondió HTTP ${response.status}`);
      }
      const { status, results, error_message } = (await response.json()) ?? {};
      if (status === 'ZERO_RESULTS') return [];
      if (status !== 'OK') {
        throw new Error(`Google Places respondió ${status ?? 'sin estado'}${error_message ? `: ${error_message}` : ''}`);
      }
      return results ?? [];
    } catch (error) {
      logError('Error fetching places', error);
      throw error;
    }
  }
}
