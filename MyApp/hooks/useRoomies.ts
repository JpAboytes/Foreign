import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRoommateMatches,
  listListings,
  type HousingListing,
  type ListingFilters,
  type RoommateMatch,
} from '../services/housingService';
import { logError } from '../services/monitoring';
import { getMyHabits } from '../services/roomieProfileService';
import { sortByMatch } from '../utils/housing';

export type RoomieSort = 'recent' | 'match';

// La compatibilidad acompaña al anuncio: si falla, la lista se muestra sin ella.
const loadMatches = async (listings: HousingListing[]): Promise<Map<string, RoommateMatch>> => {
  try {
    return await getRoommateMatches(listings.filter((l) => l.kind !== 'whole_place').map((l) => l.id));
  } catch (e) {
    logError('Error obteniendo la compatibilidad', e);
    return new Map();
  }
};

/**
 * Anuncios de un campus con filtros y orden. Sin usuario o sin campus no carga nada.
 * `load` actualiza en silencio (al volver a la pantalla), `reload` es el reintento y `refresh` el gesto de jalar.
 */
export function useRoomies(userId: string | null | undefined, filters: ListingFilters | null, sort: RoomieSort) {
  const [listings, setListings] = useState<HousingListing[]>([]);
  const [matches, setMatches] = useState<Map<string, RoommateMatch>>(new Map());
  const [hasHabits, setHasHabits] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Solo cuenta la última petición: al cambiar filtros, una respuesta lenta no pisa a la nueva.
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!userId || !filters) return;
    const request = ++latest.current;
    try {
      const [found, habits] = await Promise.all([
        listListings(filters),
        getMyHabits(userId).catch((e) => {
          logError('Error consultando los hábitos', e);
          return undefined;
        }),
      ]);
      const compatibility = habits ? await loadMatches(found) : new Map<string, RoommateMatch>();
      if (request !== latest.current) return;
      setListings(found);
      setMatches(compatibility);
      setHasHabits(habits === undefined ? null : habits !== null);
      setError(null);
    } catch (e) {
      if (request !== latest.current) return;
      logError('Error cargando roomies', e);
      setError('No pudimos cargar las publicaciones. Revisa tu internet.');
    }
    setLoading(false);
  }, [userId, filters]);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    await load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // Con otros filtros, lo que se veía ya no corresponde.
  useEffect(() => {
    setLoading(true);
    setListings([]);
  }, [filters]);

  const sorted = useMemo(
    () => (sort === 'match' ? sortByMatch(listings, (id) => matches.get(id)?.level) : listings),
    [listings, matches, sort]
  );

  return { listings: sorted, matches, hasHabits, loading, refreshing, error, load, reload, refresh };
}
