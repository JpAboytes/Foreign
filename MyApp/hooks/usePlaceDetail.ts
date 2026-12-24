import { useCallback, useState } from 'react';
import type { MapLocation } from '../services/mapService';

/** Lugar elegido en el mapa: primero su tarjeta y, al tocarla, el detalle. */
export function usePlaceDetail() {
  const [selectedPlace, setSelectedPlace] = useState<MapLocation | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);

  const openDetail = useCallback(() => setDetailVisible(true), []);
  const closeDetail = useCallback(() => setDetailVisible(false), []);
  const clearPlace = useCallback(() => {
    setDetailVisible(false);
    setSelectedPlace(null);
  }, []);

  return { selectedPlace, detailVisible, selectPlace: setSelectedPlace, openDetail, closeDetail, clearPlace };
}
