import { useCallback, useState } from 'react';
import { getListing, getRoommateMatches, type HousingListing, type RoommateMatch } from '../services/housingService';
import { logError } from '../services/monitoring';
import { getMyHabits } from '../services/roomieProfileService';
import { isListingAvailable } from '../utils/housing';

/**
 * Un anuncio con su compatibilidad. `listing` es null si ya no está disponible; el dueño y un admin sí lo ven.
 * `load` actualiza en silencio y `reload` es el reintento.
 */
export function useRoomieDetail(listingId: string | undefined, userId: string | undefined, isAdmin: boolean) {
  const [listing, setListing] = useState<HousingListing | null>(null);
  const [match, setMatch] = useState<RoommateMatch>();
  const [hasHabits, setHasHabits] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!listingId || !userId) {
      setLoading(false);
      return;
    }
    try {
      const found = await getListing(listingId);
      const visible = found && (found.ownerId === userId || isAdmin || isListingAvailable(found)) ? found : null;
      if (visible && visible.ownerId !== userId && visible.kind !== 'whole_place') {
        try {
          const habits = await getMyHabits(userId);
          setHasHabits(habits !== null);
          setMatch(habits ? (await getRoommateMatches([listingId])).get(listingId) : undefined);
        } catch (e) {
          logError('Error obteniendo la compatibilidad', e);
        }
      }
      setListing(visible);
      setError(null);
    } catch (e) {
      logError('Error cargando el anuncio', e);
      setError('No pudimos cargar la publicación. Revisa tu internet.');
    } finally {
      setLoading(false);
    }
  }, [listingId, userId, isAdmin]);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    await load();
  }, [load]);

  return { listing, match, hasHabits, loading, error, load, reload };
}
