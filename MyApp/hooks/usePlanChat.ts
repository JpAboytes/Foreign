import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { MESSAGES_PAGE, subscribeToPlanChat, type PlanChat } from '../services/planChatService';

/**
 * El chat de un plan, con el plan, en tiempo real mientras la pantalla está a la vista. Al volver se lee otra vez: desde
 * el plan o un perfil la persona pudo salirse o bloquear a alguien. Sin cuenta todavía sigue cargando: al abrir desde un aviso,
 * la sesión llega después que la pantalla. `refresh` vuelve a leer sin ocultar los mensajes; `reload` muestra la carga.
 */
export function usePlanChat(planId: string | undefined, userId: string | null | undefined) {
  const [chat, setChat] = useState<PlanChat | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(MESSAGES_PAGE);

  useFocusEffect(
    useCallback(() => {
      if (!planId) setLoading(false);
      if (!planId || !userId) return;
      return subscribeToPlanChat(
        planId,
        userId,
        limit,
        (next) => {
          setChat(next);
          setError(null);
          setLoading(false);
        },
        () => {
          setError('No pudimos cargar el chat. Revisa tu conexión.');
          setLoading(false);
        },
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` solo vuelve a suscribir
    }, [planId, userId, limit, attempt]),
  );

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    refresh();
  }, [refresh]);

  const count = chat?.messages.length ?? 0;
  const loadOlder = useCallback(() => {
    // Menos de los pedidos: ya están todos.
    if (count >= limit) setLimit(limit + MESSAGES_PAGE);
  }, [count, limit]);

  return { chat, loading, error, reload, refresh, loadOlder };
}
