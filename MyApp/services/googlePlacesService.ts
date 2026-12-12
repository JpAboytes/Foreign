import axios from 'axios';

import { logError } from './monitoring';
export class GooglePlacesService {
  private apiKey: string;

  constructor(options: { apiKey: string }) {
    this.apiKey = options.apiKey;
  }

  async fetchPlaces(params: { latitude: number; longitude: number; query: string; radius?: number; }) {
    const { latitude, longitude, query, radius = 2000 } = params;
    try {
      const response = await axios.get('https://maps.googleapis.com/maps/api/place/textsearch/json', {
        params: {
          query,
          location: `${latitude},${longitude}`,
          radius,
          key: this.apiKey,
        },
      });
      const { status, results, error_message } = response.data ?? {};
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
