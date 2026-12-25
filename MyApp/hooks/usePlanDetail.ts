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

  const load = useCallback(async () => {
    // Sin cuenta todavía sigue cargando: al abrir desde un aviso, la sesión llega después que la pantalla.
    if (!planId) setLoading(false);
    if (!planId || !userId) return;
    request.current += 1;
    const current = request.current;
    try {
      // Sin la lista de amigos solo falta la etiqueta «De tus amigos»: no impide ver el plan.
      const [next, friends] = await Promise.all([getPlan(planId, userId), getFriendIds(userId).catch(() => [])]);
      if (current !== request.current) return;
      setPlan(next);
      setFriendIds(friends);
      setError(null);
    } catch (e) {
      logError('Error cargando el plan', e);
      if (current === request.current) setError('No pudimos cargar el plan. Revisa tu conexión.');
    }
    if (current === request.current) setLoading(false);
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

  // Lo que muestra la pantalla después es lo que dice el servidor, también cuando rechaza la operación.
  const run = useCallback(
    async (operation: (id: string) => Promise<void>) => {
      if (!planId || running.current) return;
      running.current = true;
      setBusy(true);
      try {
        await operation(planId);
      } finally {
        await load();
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
    leave: useCallback(() => run(leavePlan), [run]),
    cancel: useCallback(() => run(cancelPlan), [run]),
    remove: useCallback((personId: string) => run((id) => removeAttendee(id, personId)), [run]),
  };
}
