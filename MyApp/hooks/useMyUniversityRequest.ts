import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getMyUniversityRequest, type UniversityRequest } from '../services/universityService';
import { logError } from '../services/monitoring';

/** Mi última solicitud de universidad. Se vuelve a leer al regresar a la pantalla; null si no hay. */
export function useMyUniversityRequest(userId: string | null | undefined) {
  const [request, setRequest] = useState<UniversityRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setRequest(await getMyUniversityRequest(userId));
      setFailed(false);
    } catch (e) {
      logError('Error cargando la solicitud de universidad', e);
      setFailed(true);
    }
    setLoading(false);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const reload = useCallback(() => {
    setLoading(true);
    void load();
  }, [load]);

  return { request, loading, failed, reload };
}
