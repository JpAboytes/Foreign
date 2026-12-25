import { useCallback, useEffect, useState } from 'react';
import { ForumCategory, getCategories } from '../services/forumService';
import { logError } from '../services/monitoring';

/** Categorías del foro. Si falla una recarga se conservan las que ya había. */
export function useForumCategories() {
  const [all, setAll] = useState<ForumCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setAll(await getCategories());
    } catch (e) {
      logError('Error al cargar categorías del foro', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Incluye las inactivas: hay preguntas viejas que las usan. */
  const find = useCallback((slug?: string | null) => all.find((category) => category.slug === slug), [all]);

  return { categories: all.filter((category) => category.isActive), find, loading, error, reload };
}
