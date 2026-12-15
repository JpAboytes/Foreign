import { useState, useEffect, useCallback } from 'react';
import { listAdminItems, type AdminMentor } from '../services/adminService';
import { logError } from '../services/monitoring';

/** Lista de mentores para el panel de administración, con estado de carga, error y reintento. */
export function useAdminMentors() {
  const [mentors, setMentors] = useState<AdminMentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      setMentors((await listAdminItems('mentors')) as AdminMentor[]);
    } catch (e) {
      logError('Error al cargar mentores', e);
      setError('No pudimos cargar los mentores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { mentors, loading, error, reload };
}
