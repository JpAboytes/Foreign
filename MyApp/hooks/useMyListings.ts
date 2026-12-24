import { useCallback, useRef, useState } from 'react';
import {
  deleteListing,
  listMyListings,
  renewListing,
  setListingStatus,
  type HousingListing,
} from '../services/housingService';
import { logError } from '../services/monitoring';
import type { ListingAction } from '../utils/housing';

const RUN: Record<Exclude<ListingAction, 'edit'>, (id: string) => Promise<unknown>> = {
  renew: renewListing,
  republish: renewListing,
  pause: (id) => setListingStatus(id, 'paused'),
  activate: (id) => setListingStatus(id, 'active'),
  take: (id) => setListingStatus(id, 'taken'),
  delete: deleteListing,
};

/**
 * Anuncios propios. `load` actualiza en silencio y `reload` es el reintento.
 * `run` aplica una acción y vuelve a leer; lanza el error para que la pantalla avise.
 */
export function useMyListings(userId?: string | null) {
  const [listings, setListings] = useState<HousingListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    if (!userId) return;
    const request = ++lastLoad.current;
    try {
      const found = await listMyListings(userId);
      if (request !== lastLoad.current) return;
      setListings(found);
      setError(null);
    } catch (e) {
      if (request !== lastLoad.current) return;
      logError('Error cargando mis anuncios', e);
      setError('No pudimos cargar tus anuncios. Revisa tu internet.');
    } finally {
      if (request === lastLoad.current) setLoading(false);
    }
  }, [userId]);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    await load();
  }, [load]);

  const run = useCallback(
    async (listingId: string, action: Exclude<ListingAction, 'edit'>) => {
      setBusyId(listingId);
      try {
        await RUN[action](listingId);
        await load();
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  return { listings, loading, error, busyId, load, reload, run };
}
