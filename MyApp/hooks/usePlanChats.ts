import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { subscribeToPlanChats, type PlanChatSummary } from '../services/planChatService';

/** Los chats de mis planes activos, en tiempo real mientras la pantalla está a la vista. */
export function usePlanChats(userId: string | null | undefined, enabled: boolean) {
  const [chats, setChats] = useState<PlanChatSummary[]>([]);
  const [settled, setSettled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Leer un chat no manda evento: se vuelve a pedir al regresar para quitar sus no leídos.
  useFocusEffect(
    useCallback(() => {
      if (!enabled || !userId) return;
      return subscribeToPlanChats(
        (list) => {
          setChats(list);
          setFailed(false);
          setSettled(true);
        },
        () => {
          setFailed(true);
          setSettled(true);
        },
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` solo vuelve a suscribir
    }, [userId, enabled, attempt]),
  );

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { chats, loading: enabled && !!userId && !settled, failed, retry };
}
