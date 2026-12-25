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
  // Solo cuenta la última lectura: la de otra cuenta o de un enfoque anterior se descarta.
  const lastRead = useRef(0);
  const account = useRef<string | null>(null);
  // Bloqueados mientras hay una lectura en curso, que puede no incluirlos.
  const added = useRef<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      const read = ++lastRead.current;
      added.current = [];
      const current = userId || null;
      if (account.current !== current) {
        account.current = current;
        setBlockedIds([]);
        setReadyFor(undefined);
      }
      if (!userId) {
        setReadyFor(null);
        return;
      }
      getBlockedIds(userId)
        .then((ids) => {
          if (read === lastRead.current) setBlockedIds([...new Set([...ids, ...added.current])]);
        })
        .catch((error) => logError('Error obteniendo usuarios bloqueados', error))
        .finally(() => {
          if (read === lastRead.current) setReadyFor(userId);
        });
    }, [userId])
  );

  const addBlocked = useCallback((id: string) => {
    added.current.push(id);
    setBlockedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  return { blockedIds, addBlocked, ready: readyFor === (userId || null) };
}
