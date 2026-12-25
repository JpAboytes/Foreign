import { useCallback, useEffect, useState } from 'react';
import { Campus, getCampus } from '../services/campusService';

/**
 * El campus con cuya hora se arma un plan. A diferencia de `useCampus`, distingue entre cargar y fallar: sin él, el
 * plan se guardaría con la hora del teléfono.
 */
export function usePlanCampus(campusId?: string | null) {
  // null si el campus ya no está activo.
  const [loaded, setLoaded] = useState<{ id: string; campus: Campus | null }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    if (!campusId) return;
    let active = true;
    getCampus(campusId)
      .then((campus) => active && setLoaded({ id: campusId, campus }))
      // El servicio ya registra el error.
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [campusId, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);
  // Si el perfil se pierde un momento, se conserva el campus que ya se leyó.
  const current = !campusId || loaded?.id === campusId ? loaded : undefined;
  return { campus: current?.campus ?? undefined, ready: !campusId || !!current, failed, retry };
}
