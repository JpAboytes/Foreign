import { useState, useEffect, useCallback } from 'react';
import { listOpenReports, resolveReport, type AdminReport } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Cola de reportes abiertos para moderación.
 * `reload` es el reintento con estado de carga; `refresh` es el pull-to-refresh (sin ocultar la lista).
 * `resolve` marca el reporte y lo quita de la cola; lanza el error para que la pantalla avise.
 */
export function useReportsQueue() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    try {
      setReports(await listOpenReports());
      setError(null);
    } catch (e) {
      logError('Error al cargar reportes', e);
      setError('No pudimos cargar los reportes.');
    }
  }, []);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    await fetchReports();
    setLoading(false);
  }, [fetchReports]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await fetchReports();
    setRefreshing(false);
  }, [fetchReports]);

  useEffect(() => {
    reload();
  }, [reload]);

  const resolve = useCallback(async (reportId: string, adminId: string, status: 'reviewed' | 'dismissed') => {
    await resolveReport(reportId, adminId, status);
    setReports((prev) => prev.filter((r) => r.id !== reportId));
  }, []);

  return { reports, loading, refreshing, error, reload, refresh, resolve };
}
