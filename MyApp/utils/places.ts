import type { MapLocation } from '../services/mapService';
import { Coords, distanceKm } from './geo';
import { normalizeText } from './profileOptions';

export const PLACE_CATEGORIES = [
  { id: 'restaurant', label: 'Comida', icon: 'restaurant-outline' },
  { id: 'housing', label: 'Vivienda', icon: 'home-outline' },
  { id: 'transport', label: 'Transporte', icon: 'bus-outline' },
  { id: 'entertainment', label: 'Diversión', icon: 'star-outline' },
  { id: 'university', label: 'Escuela', icon: 'school-outline' },
  { id: 'other', label: 'Otro', icon: 'location-outline' },
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]['id'];

export const PLACE_SCOPES = [
  { id: 'community', label: 'Comunidad' },
  { id: 'university', label: 'Mi uni' },
  { id: 'friends', label: 'Amigos' },
] as const;
export type PlaceScope = (typeof PLACE_SCOPES)[number]['id'];

/** Radio de «cerca de tu campus». */
export const NEARBY_KM = 30;

/** Los lugares anteriores a las categorías se guardaron como «favoritos»: cuentan como «Otro». */
export const placeCategory = (types: string[]) =>
  PLACE_CATEGORIES.find((category) => types.includes(category.id)) ??
  PLACE_CATEGORIES[PLACE_CATEGORIES.length - 1];

export const averageRating = (ratings: { stars: number }[]): number | null =>
  ratings.length ? ratings.reduce((sum, rating) => sum + rating.stars, 0) / ratings.length : null;

/** «A 600 m», «A 2.3 km» */
export const distanceLabel = (km: number): string =>
  km < 0.995 ? `A ${Math.max(10, Math.round(km * 100) * 10)} m` : `A ${km < 10 ? km.toFixed(1) : Math.round(km)} km`;

/** «4.6 (12)» o null si nadie ha calificado. */
export const ratingLabel = (ratings: { stars: number }[]): string | null => {
  const average = averageRating(ratings);
  return average === null ? null : `${average.toFixed(1)} (${ratings.length})`;
};

export interface PlaceFilter {
  scope: PlaceScope;
  category: PlaceCategory | null;
  userId: string | null;
  friendIds: string[];
  university?: string;
  /** Centro de «cerca»; null cuando no hay campus ni ubicación. */
  center: Coords | null;
}

/** Lugares del filtro elegido. Los propios salen siempre, estén donde estén. */
export const filterPlaces = (
  places: MapLocation[],
  { scope, category, userId, friendIds, university, center }: PlaceFilter
): MapLocation[] =>
  places.filter((place) => {
    if (category && placeCategory(place.type).id !== category) return false;
    if (place.createdBy === userId) return true;
    if (scope === 'friends') return friendIds.includes(place.createdBy);
    if (center && distanceKm(center, place.geoPoint) > NEARBY_KM) return false;
    if (scope === 'community') return true;
    return !!university && normalizeText(place.author?.university ?? '') === normalizeText(university);
  });
