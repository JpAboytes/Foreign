import { useState } from 'react';
import type { PlaceCategory, PlaceScope } from '../utils/places';

/** Filtros del mapa: de quién son los lugares y de qué tipo (null = todos). */
export function useMapFilters() {
  const [scope, setScope] = useState<PlaceScope>('community');
  const [category, setCategory] = useState<PlaceCategory | null>(null);

  return { scope, setScope, category, setCategory };
}
