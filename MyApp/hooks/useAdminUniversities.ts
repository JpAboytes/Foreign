import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listAdminUniversities, listUniversityRequests, type AdminUniversity } from '../services/adminUniversityService';
import { logError } from '../services/monitoring';
import { groupRequests, type RequestGroup } from '../utils/universityRequests';

const loadGroups = async () => groupRequests(await listUniversityRequests());

/**
 * Lista del panel que se vuelve a leer cada vez que la pantalla toma el foco, sin ocultar lo que ya se ve.
 * `reload` es el reintento con estado de carga; `refresh` es deslizar para actualizar.
 */
function useAdminList<T>(fetchItems: () => Promise<T[]>, message: string) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const next = await fetchItems();
      if (turn !== latest.current) return;
      setItems(next);
      setError(null);
    } catch (e) {
      logError(message, e);
      if (turn === latest.current) setError(message);
    }
  }, [fetchItems, message]);

  const reload = useCallback(async () => {
    setError(null);
    await load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { items, loading: items === null && error === null, refreshing, error, load, reload, refresh };
}

export const useUniversityRequests = () =>
  useAdminList<RequestGroup>(loadGroups, 'No pudimos cargar las solicitudes.');

export const useAdminUniversities = () =>
  useAdminList<AdminUniversity>(listAdminUniversities, 'No pudimos cargar las universidades.');
