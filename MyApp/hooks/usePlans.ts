import { useCallback, useEffect, useRef, useState } from 'react';
import { listMyPlans, listUpcomingPlans, type Plan } from '../services/planService';
import { logError } from '../services/monitoring';

/** Planes por venir y los míos. `reload` muestra la carga; `refresh` actualiza sin ocultar la lista. */
export function usePlans(userId: string | null | undefined, campusId: string | null) {
  const [upcoming, setUpcoming] = useState<Plan[]>([]);
  const [mine, setMine] = useState<Plan[]>([]);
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
      const [next, own] = await Promise.all([listUpcomingPlans(userId, campusId), listMyPlans(userId)]);
      if (current !== request.current) return;
      setUpcoming(next);
      setMine(own);
      setError(null);
    } catch (e) {
      logError('Error cargando planes', e);
      if (current === request.current) setError('No pudimos cargar los planes. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
  }, [userId, campusId]);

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

  return { upcoming, mine, loading, refreshing, error, load, reload, refresh };
}
