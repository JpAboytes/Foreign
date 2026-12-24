import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Ids de usuarios bloqueados por `userId`; `addBlocked` actualiza la lista al bloquear a alguien.
 * `ready` es true cuando terminó la primera lectura, aunque haya fallado.
 * Se vuelve a leer al enfocar la pantalla: pudo bloquear o desbloquear en otra (p. ej. desde el chat).
 */
export function useBlockedIds(userId: string | null | undefined) {
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  // Una respuesta anterior al último bloqueo (o de otra cuenta) se descarta.
  const lastRequest = useRef(0);

  useFocusEffect(
    useCallback(() => {
      const request = ++lastRequest.current;
      if (!userId) {
        setBlockedIds([]);
        setReady(true);
        return;
      }
      getBlockedIds(userId)
        .then((ids) => {
          if (request === lastRequest.current) setBlockedIds(ids);
        })
        .catch((error) => logError('Error obteniendo usuarios bloqueados', error))
        .finally(() => setReady(true));
    }, [userId])
  );

  const addBlocked = useCallback((id: string) => {
    lastRequest.current++;
    setBlockedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  return { blockedIds, addBlocked, ready };
}
