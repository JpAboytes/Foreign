import { useState, useEffect, useCallback } from 'react';
import { findDirectSession, MESSAGES_PAGE, subscribeToChatMessages, RealtimeChatMessage } from '../services/chatService';
import { logError } from '../services/monitoring';

/**
 * Mensajes en tiempo real del chat directo con un amigo. `userId` null/undefined = sin sesión
 * (no carga). Si aún no hay conversación, `sessionId` es null y `messages` queda vacío; la
 * pantalla la crea al enviar el primer mensaje y llama a `setSessionId`.
 * `reload` vuelve a buscar la conversación y a suscribirse; `loadOlder` trae los mensajes anteriores.
 */
export function useDirectChat(userId?: string | null, friendId?: string, authLoading = false) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<RealtimeChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(MESSAGES_PAGE);

  // 1) Buscar la sesión con el amigo (se crea al enviar el primer mensaje)
  useEffect(() => {
    if (!userId || !friendId) {
      if (!authLoading) setLoading(false);
      return;
    }
    let active = true;
    findDirectSession(userId, friendId)
      .then((id) => {
        if (!active) return;
        setSessionId(id);
        if (!id) setLoading(false);
      })
      .catch((e) => {
        logError('Error buscando el chat', e);
        if (!active) return;
        setError('No pudimos cargar la conversación.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, friendId, authLoading, attempt]);

  // 2) Mensajes en tiempo real (el servicio cierra el canal en el cleanup)
  useEffect(() => {
    if (!sessionId) {
      setMessages([]);
      return;
    }
    return subscribeToChatMessages(
      sessionId,
      (list) => {
        setMessages(list);
        setError(null);
        setLoading(false);
      },
      () => {
        setError('No pudimos cargar los mensajes.');
        setLoading(false);
      },
      limit
    );
  }, [sessionId, attempt, limit]);

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  const count = messages.length;
  const loadOlder = useCallback(() => {
    // Menos de los pedidos: ya están todos.
    if (count >= limit) setLimit(limit + MESSAGES_PAGE);
  }, [count, limit]);

  return { sessionId, setSessionId, messages, loading, error, reload, loadOlder };
}
