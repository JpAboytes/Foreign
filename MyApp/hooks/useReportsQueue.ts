import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert } from '../utils/alerts';
import { listOpenReports, resolveReport, type AdminReport } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Cola de reportes abiertos para moderación. Se vuelve a leer cada vez que la pantalla toma el foco: el aviso de
 * un reporte nuevo puede abrir la cola que ya estaba montada.
 * `error` solo existe si no hay lista que mostrar. `reload` es el reintento con estado de carga; `refresh` es el
 * pull-to-refresh y avisa si falla; `refreshSilently` actualiza sin avisar.
 * `resolve` marca el reporte y lo quita de la cola; lanza el error para que la pantalla avise.
 */
export function useReportsQueue() {
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  // Solo cuenta la última lectura.
  const lastRequest = useRef(0);
  // Una lectura que empezó antes de cerrar un reporte todavía lo trae abierto.
  const resolved = useRef(new Set<string>());

  const load = useCallback(async (notify = false) => {
    const request = ++lastRequest.current;
    try {
      const list = await listOpenReports();
      if (request !== lastRequest.current) return;
      setReports(list.filter((report) => !resolved.current.has(report.id)));
      setFailed(false);
    } catch (e) {
      logError('Error al cargar reportes', e);
      if (request !== lastRequest.current) return;
      setFailed(true);
      if (notify) Alert.alert('Error', 'No se pudieron actualizar los reportes. Inténtalo de nuevo.');
    }
  }, []);

  const refreshSilently = useCallback(() => load(), [load]);

  const reload = useCallback(() => {
    setFailed(false);
    return load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const resolve = useCallback(async (reportId: string, adminId: string, status: 'reviewed' | 'dismissed') => {
    await resolveReport(reportId, adminId, status);
    resolved.current.add(reportId);
    setReports((prev) => prev && prev.filter((r) => r.id !== reportId));
  }, []);

  return {
    reports: reports ?? [],
    loading: !reports && !failed,
    refreshing,
    error: !reports && failed ? 'No pudimos cargar los reportes.' : null,
    reload,
    refresh,
    refreshSilently,
    resolve,
  };
}
