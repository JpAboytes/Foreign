import { useCallback, useEffect, useState } from 'react';
import { subscribeToPlanChat, type PlanChat } from '../services/planChatService';

/**
 * El chat de un plan en tiempo real, con el plan. Sin cuenta todavía sigue cargando: al abrir desde un aviso,
 * la sesión llega después que la pantalla. `refresh` vuelve a leer sin ocultar los mensajes; `reload` muestra la carga.
 */
export function usePlanChat(planId: string | undefined, userId: string | null | undefined) {
  const [chat, setChat] = useState<PlanChat | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!planId) setLoading(false);
    if (!planId || !userId) return;
    return subscribeToPlanChat(
      planId,
      userId,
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
  }, [planId, userId, attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    refresh();
  }, [refresh]);

  return { chat, loading, error, reload, refresh };
}
