import { useCallback, useEffect, useRef, useState } from 'react';
import { getBlockedIds, excludeBlocked } from '../services/moderationService';
import { listAvailableRaites, listMyRaites, type MyRaite, type RaiteTrip } from '../services/raiteTripService';
import { getVerifiedUniversity } from '../services/universityService';
import { logError } from '../services/monitoring';

/**
 * Raites disponibles y propios. `university` es null si la persona no ha verificado su correo; en ese caso no se
 * piden raites. `reload` muestra la carga; `refresh` actualiza sin ocultar la lista.
 */
export function useRaites(userId: string | null | undefined) {
  const [university, setUniversity] = useState<string | null>(null);
  const [available, setAvailable] = useState<RaiteTrip[]>([]);
  const [mine, setMine] = useState<MyRaite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    request.current += 1;
    const current = request.current;
    try {
      const verified = await getVerifiedUniversity(userId);
      const [trips, own, blocked] = verified
        ? await Promise.all([listAvailableRaites(userId, verified), listMyRaites(userId), getBlockedIds(userId)])
        : [[], [], []];
      if (current !== request.current) return;
      setUniversity(verified);
      setAvailable(excludeBlocked(trips, blocked, (trip) => trip.driver.id));
      setMine(own);
      setError(null);
    } catch (e) {
      logError('Error cargando raites', e);
      if (current === request.current) setError('No pudimos cargar los raites. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
  }, [userId]);

  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );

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

  return { university, available, mine, loading, refreshing, error, load, reload, refresh };
}
