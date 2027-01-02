import { useCallback, useRef, useState } from 'react';
import {
  HousingRuleError,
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

type Action = keyof typeof RUN;

const time = (date: string) => new Date(date).getTime();

// Si lo leído demuestra que la acción quedó guardada, aunque se haya perdido la respuesta. `before` es el anuncio antes.
const SAVED: Record<Action, (after: HousingListing | undefined, before?: HousingListing) => boolean> = {
  renew: (after, before) =>
    !!before && after?.status === 'active' && time(after.expiresAt) > time(before.expiresAt),
  republish: (after, before) => SAVED.renew(after, before),
  pause: (after) => after?.status === 'paused',
  activate: (after) => after?.status === 'active',
  take: (after) => after?.status === 'taken',
  delete: (after) => !after,
};

/**
 * Anuncios propios. `load` actualiza en silencio y `reload` es el reintento.
 * `run` aplica una acción y vuelve a leer; si no quedó guardada, lanza el error para que la pantalla avise.
 */
export function useMyListings(userId?: string | null) {
  const [listings, setListings] = useState<HousingListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const lastLoad = useRef(0);
  // Lo último leído, para que `run` no compare contra una lista vieja.
  const latest = useRef<HousingListing[]>([]);

  // Devuelve lo que se leyó, o undefined si no se pudo leer.
  const load = useCallback(async (): Promise<HousingListing[] | undefined> => {
    if (!userId) return undefined;
    const request = ++lastLoad.current;
    try {
      const found = await listMyListings(userId);
      if (request !== lastLoad.current) return found;
      latest.current = found;
      setListings(found);
      setError(null);
      return found;
    } catch (e) {
      if (request !== lastLoad.current) return undefined;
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
        const byId = (listing: HousingListing) => listing.id === listingId;
        const before = latest.current.find(byId);
        let failure: { error: unknown } | null = null;
        try {
          await RUN[action](listingId);
        } catch (e) {
          failure = { error: e };
        }
        const current = await load();
        if (!failure) return;
        // El rechazo de la base es definitivo; lo demás pudo ser solo la respuesta perdida.
        if (failure.error instanceof HousingRuleError || !current || !SAVED[action](current.find(byId), before)) {
          throw failure.error;
        }
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  return { listings, loading, error, busyId, load, reload, run };
}
