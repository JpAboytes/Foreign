export interface Coords {
  latitude: number;
  longitude: number;
}

const KM_PER_DEGREE = 111.32;
const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Distancia en línea recta (haversine). */
export const distanceKm = (a: Coords, b: Coords): number => {
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
};

/** Rectángulo que contiene el círculo; sirve para consultar con el índice de coordenadas. */
export const boundingBox = (center: Coords, radiusKm: number) => {
  const latitude = radiusKm / KM_PER_DEGREE;
  const longitude = latitude / Math.cos(radians(center.latitude));
  return {
    minLatitude: center.latitude - latitude,
    maxLatitude: center.latitude + latitude,
    minLongitude: center.longitude - longitude,
    maxLongitude: center.longitude + longitude,
  };
};
