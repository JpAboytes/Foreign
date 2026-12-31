import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelPlan, getPlan, leavePlan, removeAttendee, type Plan } from '../services/planService';
import { getFriendIds } from '../services/profileService';
import { logError } from '../services/monitoring';

/** Un plan y cuáles de sus asistentes son mis amigos. `plan` es null cuando ya no está disponible. */
export function usePlanDetail(planId: string | undefined, userId: string | null | undefined) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const request = useRef(0);

  // Devuelve lo que se leyó, o undefined si no se pudo leer.
  const load = useCallback(async (): Promise<Plan | null | undefined> => {
    // Sin cuenta todavía sigue cargando: al abrir desde un aviso, la sesión llega después que la pantalla.
    if (!planId) setLoading(false);
    if (!planId || !userId) return undefined;
    request.current += 1;
    const current = request.current;
    let next: Plan | null | undefined;
    try {
      // Sin la lista de amigos solo falta la etiqueta «De tus amigos»: no impide ver el plan.
      const [read, friends] = await Promise.all([getPlan(planId, userId), getFriendIds(userId).catch(() => [])]);
      next = read;
      if (current !== request.current) return next;
      setPlan(next);
      setFriendIds(friends);
      setError(null);
    } catch (e) {
      logError('Error cargando el plan', e);
      if (current === request.current) setError('No pudimos cargar el plan. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
    return next;
  }, [planId, userId]);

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
  // respuesta pero sí se guardó (`saved`), no es una falla.
  const run = useCallback(
    async (operation: (id: string) => Promise<void>, saved: (current: Plan) => boolean) => {
      if (!planId || running.current) return;
      running.current = true;
      setBusy(true);
      try {
        let failure: { error: unknown } | null = null;
        try {
          await operation(planId);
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
    [planId, load],
  );

  return {
    plan,
    friendIds,
    loading,
    error,
    busy,
    load,
    reload,
    leave: useCallback(() => run(leavePlan, ({ myStatus }) => myStatus === 'left'), [run]),
    cancel: useCallback(() => run(cancelPlan, ({ status }) => status === 'cancelled'), [run]),
    remove: useCallback(
      (personId: string) =>
        run(
          (id) => removeAttendee(id, personId),
          ({ people }) => !people.some((person) => person.id === personId),
        ),
      [run],
    ),
  };
}
