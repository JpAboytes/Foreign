import { useState, useEffect, useCallback } from 'react';
import { getEditableItem } from '../services/adminService';
import { logError } from '../services/monitoring';

type EditableCategory = 'users' | 'mentors';

/** Carga un estudiante o mentor para editarlo desde el panel admin, con estado de carga, error y reintento. */
export function useEditableItem(category: string, itemId: string) {
  const editable = (category === 'users' || category === 'mentors') && !!itemId;
  const [item, setItem] = useState<{ name: string; areas: string[] } | null>(null);
  const [loading, setLoading] = useState(editable);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!editable) return;
    setError(null);
    setLoading(true);
    try {
      setItem(await getEditableItem(category as EditableCategory, itemId));
    } catch (e) {
      logError('Error al cargar el elemento', e);
      setError('No pudimos cargar el elemento.');
    } finally {
      setLoading(false);
    }
  }, [category, itemId, editable]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { item, loading, error, reload };
}
