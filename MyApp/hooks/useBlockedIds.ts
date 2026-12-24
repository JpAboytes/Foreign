import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Ids de usuarios bloqueados por `userId`; `addBlocked` actualiza la lista al bloquear a alguien.
 * `ready` es true cuando terminó la primera lectura de esa cuenta, aunque haya fallado.
 * Se vuelve a leer al enfocar la pantalla: pudo bloquear o desbloquear en otra (p. ej. desde el chat).
 */
export function useBlockedIds(userId: string | null | undefined) {
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [readyFor, setReadyFor] = useState<string | null>();
  // Una respuesta anterior al último bloqueo (o de otra cuenta) se descarta.
  const lastRequest = useRef(0);
  const account = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const request = ++lastRequest.current;
      const current = userId || null;
      if (account.current !== current) {
        account.current = current;
        setBlockedIds([]);
      }
      if (!userId) {
        setReadyFor(null);
        return;
      }
      getBlockedIds(userId)
        .then((ids) => {
          if (request === lastRequest.current) setBlockedIds(ids);
        })
        .catch((error) => logError('Error obteniendo usuarios bloqueados', error))
        .finally(() => {
          if (account.current === userId) setReadyFor(userId);
        });
    }, [userId])
  );

  const addBlocked = useCallback((id: string) => {
    lastRequest.current++;
    setBlockedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  return { blockedIds, addBlocked, ready: readyFor === (userId || null) };
}
