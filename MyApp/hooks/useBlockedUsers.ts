import { useState, useCallback, useRef } from 'react';
import { BlockedUser, listBlockedUsers, unblockUser } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Usuarios bloqueados por `userId`.
 * `error` solo existe si no hay lista que mostrar. `reload` es el reintento con estado de carga; `refresh` actualiza
 * en silencio (p. ej. al volver a enfocar la pantalla) y, si falla, conserva la lista anterior.
 * `unblock` desbloquea y lo quita de la lista; lanza el error para que la pantalla avise.
 */
export function useBlockedUsers(userId?: string | null) {
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // Solo cuenta la última lectura: una anterior regresaría a quien ya desbloqueaste.
  const lastRequest = useRef(0);

  const refresh = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    const request = ++lastRequest.current;
    try {
      const list = await listBlockedUsers(userId);
      if (request !== lastRequest.current) return;
      setBlocked(list);
      setFailed(false);
    } catch (e) {
      logError('Error al cargar usuarios bloqueados', e);
      if (request !== lastRequest.current) return;
      setFailed(true);
    }
    setLoading(false);
  }, [userId]);

  const reload = useCallback(async () => {
    setFailed(false);
    setLoading(true);
    await refresh();
  }, [refresh]);

  const unblock = useCallback(
    async (blockedId: string) => {
      if (!userId) return;
      await unblockUser(userId, blockedId);
      // Una lectura que empezó antes de desbloquear todavía lo trae.
      lastRequest.current += 1;
      setBlocked((prev) => prev && prev.filter((b) => b.id !== blockedId));
    },
    [userId]
  );

  return {
    blocked: blocked ?? [],
    loading,
    error: !blocked && failed ? 'No pudimos cargar tus usuarios bloqueados.' : null,
    reload,
    refresh,
    unblock,
  };
}
