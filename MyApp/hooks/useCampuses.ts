import { useCallback, useEffect, useState } from 'react';
import { Campus, getActiveCampuses } from '../services/campusService';

export function useCampuses() {
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCampuses(await getActiveCampuses());
    } catch {
      setError('No pudimos cargar los campus. Revisa tu conexión.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { campuses, loading, error, reload };
}
