import { useState, useEffect, useCallback, useRef } from 'react';
import {
  MESSAGES_PAGE,
  subscribeToChatMessages,
  subscribeToDirectSession,
  RealtimeChatMessage,
} from '../services/chatService';

/**
 * Mensajes en tiempo real del chat directo con un amigo. `userId` null/undefined = sin sesión
 * (no carga). Si aún no hay conversación, `sessionId` es null y `messages` queda vacío; la
 * pantalla la crea al enviar el primer mensaje y llama a `setSessionId`, o se encuentra sola si la
 * otra persona escribe primero.
 * `reload` vuelve a buscar la conversación y a suscribirse; `loadOlder` trae los mensajes anteriores.
 */
export function useDirectChat(userId?: string | null, friendId?: string, authLoading = false) {
  const [sessionId, setFoundSession] = useState<string | null>(null);
  const stopSearch = useRef<() => void>(undefined);
  const [messages, setMessages] = useState<RealtimeChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(MESSAGES_PAGE);

  // La conversación es de estas dos personas: si cambia alguna, la anterior ya no sirve.
  useEffect(() => setFoundSession(null), [userId, friendId]);

  // Con la conversación ya en pantalla se deja de buscar: una respuesta tardía no debe cambiarla ni mostrar error.
  const setSessionId = useCallback((id: string) => {
    stopSearch.current?.();
    setFoundSession(id);
  }, []);

  // 1) Buscar la sesión con el amigo (se crea con el primer mensaje, de quien sea). Mientras no exista se sigue
  // escuchando: si no, lo que mandara la otra persona no salía hasta volver a abrir el chat.
  useEffect(() => {
    if (!userId || !friendId) {
      if (!authLoading) setLoading(false);
      return;
    }
    const stop = subscribeToDirectSession(
      userId,
      friendId,
      (id) => {
        if (id) {
          setSessionId(id);
          return;
        }
        setError(null);
        setLoading(false);
      },
      () => {
        setError('No pudimos cargar la conversación.');
        setLoading(false);
      }
    );
    stopSearch.current = stop;
    return stop;
  }, [userId, friendId, authLoading, attempt, setSessionId]);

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
