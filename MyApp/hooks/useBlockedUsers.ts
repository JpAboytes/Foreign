import { useState, useCallback } from 'react';
import { BlockedUser, listBlockedUsers, unblockUser } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Usuarios bloqueados por `userId`.
 * `reload` es el reintento con estado de carga; `refresh` actualiza en silencio (p. ej. al volver a enfocar la pantalla).
 * `unblock` desbloquea y lo quita de la lista; lanza el error para que la pantalla avise.
 */
export function useBlockedUsers(userId?: string | null) {
  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      setBlocked(await listBlockedUsers(userId));
      setError(null);
    } catch (e) {
      logError('Error al cargar usuarios bloqueados', e);
      setError('No pudimos cargar tus usuarios bloqueados.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const reload = useCallback(async () => {
    setError(null);
    setLoading(true);
    await refresh();
  }, [refresh]);

  const unblock = useCallback(
    async (blockedId: string) => {
      if (!userId) return;
      await unblockUser(userId, blockedId);
      setBlocked((prev) => prev.filter((b) => b.id !== blockedId));
    },
    [userId]
  );

  return { blocked, loading, error, reload, refresh, unblock };
}
