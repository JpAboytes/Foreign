import { useCallback, useEffect, useRef, useState } from 'react';
import { getBlockedIds, excludeBlocked } from '../services/moderationService';
import { listAvailableRaites, listMyRaites, type MyRaite, type RaiteTrip } from '../services/raiteTripService';
import {
  getMyUniversityRequest,
  getMyVerification,
  type UniversityRequest,
  type UniversityVerification,
} from '../services/universityService';
import { logError } from '../services/monitoring';
import { isVerified } from '../utils/universities';

/**
 * Raites disponibles y propios. `university` es null si la persona no tiene una verificación vigente: entonces no hay
 * disponibles, pero si alguna vez la tuvo (`verification` vencida o sin dominio) conserva los que publicó y sus lugares
 * aceptados. `request` es su solicitud de universidad en revisión. `reload` muestra la carga; `refresh` actualiza sin ocultar la lista.
 */
export function useRaites(userId: string | null | undefined) {
  const [university, setUniversity] = useState<string | null>(null);
  const [verification, setVerification] = useState<UniversityVerification | null>(null);
  const [request, setRequest] = useState<UniversityRequest | null>(null);
  const [available, setAvailable] = useState<RaiteTrip[]>([]);
  const [mine, setMine] = useState<MyRaite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadId = useRef(0);

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    loadId.current += 1;
    const current = loadId.current;
    try {
      const status = await getMyVerification();
      const verified = isVerified(status) ? (status.university ?? null) : null;
      const [trips, own, blocked, latest] = await Promise.all([
        verified ? listAvailableRaites(userId, verified) : [],
        status.status === 'none' ? [] : listMyRaites(userId),
        verified ? getBlockedIds(userId) : [],
        // Solo cambia el mensaje de quien no puede entrar.
        verified ? null : getMyUniversityRequest(userId).catch(() => null),
      ]);
      if (current !== loadId.current) return;
      setVerification(status);
      setRequest(latest?.status === 'in_review' ? latest : null);
      setUniversity(verified);
      setAvailable(excludeBlocked(trips, blocked, (trip) => trip.driver.id));
      setMine(verified ? own : own.filter(({ seat }) => seat === null || seat === 'accepted'));
      setError(null);
    } catch (e) {
      logError('Error cargando raites', e);
      if (current === loadId.current) setError('No pudimos cargar los raites. Revisa tu conexión.');
    }
    if (current === loadId.current) setLoading(false);
  }, [userId]);

  useEffect(
    () => () => {
      loadId.current += 1;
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

  return { university, verification, request, available, mine, loading, refreshing, error, load, reload, refresh };
}
