import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelRaite,
  cancelSeat,
  getRaiteDetail,
  requestSeat,
  respondToSeat,
  type RaiteDetail,
} from '../services/raiteTripService';
import { logError } from '../services/monitoring';

/** Un raite con mi lugar y, si manejo yo, sus solicitudes. `detail` es null cuando ya no está disponible. */
export function useRaiteDetail(raiteId: string | undefined, userId: string | null | undefined) {
  const [detail, setDetail] = useState<RaiteDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    if (!raiteId || !userId) {
      setLoading(false);
      return;
    }
    request.current += 1;
    const current = request.current;
    try {
      const next = await getRaiteDetail(raiteId, userId);
      if (current !== request.current) return;
      setDetail(next);
      setError(null);
    } catch (e) {
      logError('Error cargando el raite', e);
      if (current === request.current) setError('No pudimos cargar el raite. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
  }, [raiteId, userId]);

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

  // Lo que muestra la pantalla después es lo que dice el servidor, también cuando rechaza la operación.
  const run = useCallback(
    async (operation: (id: string) => Promise<void>) => {
      if (!raiteId || running.current) return;
      running.current = true;
      setBusy(true);
      try {
        await operation(raiteId);
      } finally {
        await load();
        running.current = false;
        setBusy(false);
      }
    },
    [raiteId, load],
  );

  return {
    detail,
    loading,
    error,
    busy,
    load,
    reload,
    request: useCallback(() => run(requestSeat), [run]),
    respond: useCallback(
      (passengerId: string, accept: boolean) => run((id) => respondToSeat(id, passengerId, accept)),
      [run],
    ),
    cancelMySeat: useCallback(() => run(cancelSeat), [run]),
    cancelTrip: useCallback(() => run(cancelRaite), [run]),
  };
}
