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

  // Devuelve lo que se leyó, o undefined si no se pudo leer.
  const load = useCallback(async (): Promise<RaiteDetail | null | undefined> => {
    if (!raiteId || !userId) {
      setLoading(false);
      return undefined;
    }
    request.current += 1;
    const current = request.current;
    let next: RaiteDetail | null | undefined;
    try {
      next = await getRaiteDetail(raiteId, userId);
      if (current !== request.current) return next;
      setDetail(next);
      setError(null);
    } catch (e) {
      logError('Error cargando el raite', e);
      if (current === request.current) setError('No pudimos cargar el raite. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
    return next;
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

  // Lo que muestra la pantalla después es lo que dice el servidor, también cuando rechaza la operación. Si se perdió la
  // respuesta pero sí se guardó (`saved`), no es una falla: ni en ese intento ni en el siguiente, que sale rechazado.
  const run = useCallback(
    async (operation: (id: string) => Promise<void>, saved: (current: RaiteDetail) => boolean) => {
      if (!raiteId || running.current) return;
      running.current = true;
      setBusy(true);
      try {
        let failure: { error: unknown } | null = null;
        try {
          await operation(raiteId);
        } catch (e) {
          failure = { error: e };
        }
        const current = await load();
        if (failure && !(current && saved(current))) throw failure.error;
      } finally {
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
    request: useCallback(() => run(requestSeat, ({ mySeat }) => mySeat !== null), [run]),
    respond: useCallback(
      (passengerId: string, accept: boolean) =>
        run(
          (id) => respondToSeat(id, passengerId, accept),
          ({ seats }) =>
            seats.some((seat) => seat.passenger.id === passengerId && seat.status === (accept ? 'accepted' : 'rejected')),
        ),
      [run],
    ),
    cancelMySeat: useCallback(() => run(cancelSeat, ({ mySeat }) => mySeat === 'cancelled'), [run]),
    cancelTrip: useCallback(() => run(cancelRaite, ({ trip }) => trip.status === 'cancelled'), [run]),
  };
}
