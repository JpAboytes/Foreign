import { useState, useEffect, useCallback, useRef } from 'react';
import { ForumAnswer, ForumQuestion, getAnswers, getQuestionDetail } from '../services/forumService';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Pregunta del foro y sus respuestas.
 * - `loading`/`error`: carga de la pregunta (pantalla completa). `reload` repite ambas cargas.
 * - `answersLoading`/`answersError`: carga de las respuestas. `loadAnswers` las recarga sin mostrar
 *   el estado de carga (al volver a enfocar la pantalla o tras responder); `refresh` es el pull-to-refresh.
 * - `hideAuthor` quita las respuestas de quien se acaba de bloquear sin esperar a la lista.
 */
export function useQuestionDetail(questionId?: string, userId?: string) {
  const [question, setQuestion] = useState<ForumQuestion | null>(null);
  const [answers, setAnswers] = useState<ForumAnswer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answersLoading, setAnswersLoading] = useState(true);
  const [answersError, setAnswersError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Solo cuenta la última lectura: una anterior quitaría lo que acabas de mandar o regresaría a quien bloqueaste.
  const lastLoad = useRef(0);

  const loadAnswers = useCallback(async () => {
    if (!questionId) return;
    const request = ++lastLoad.current;
    try {
      // Si falla, falla la carga: sin los bloqueos saldrían las respuestas de quien bloqueaste.
      const blockedIds = userId ? await getBlockedIds(userId) : [];
      const loaded = await getAnswers(questionId, userId, blockedIds);
      if (request !== lastLoad.current) return;
      setAnswers(loaded);
      setAnswersError(null);
    } catch (e) {
      logError('Error al obtener respuestas', e);
      if (request !== lastLoad.current) return;
      setAnswersError('No pudimos cargar las respuestas.');
    }
    setAnswersLoading(false);
    setRefreshing(false);
  }, [questionId, userId]);

  useEffect(() => {
    if (!questionId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    getQuestionDetail(questionId)
      .then((loaded) => active && setQuestion(loaded))
      .catch((e) => {
        logError('Error al obtener pregunta', e);
        if (active) setError('No pudimos cargar la pregunta.');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [questionId, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setAnswersError(null);
    setLoading(true);
    setAnswersLoading(true);
    setAttempt((n) => n + 1);
    loadAnswers();
  }, [loadAnswers]);

  // Reintento solo de las respuestas (con estado de carga)
  const reloadAnswers = useCallback(() => {
    setAnswersError(null);
    setAnswersLoading(true);
    loadAnswers();
  }, [loadAnswers]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    loadAnswers();
  }, [loadAnswers]);

  const hideAuthor = useCallback(
    (authorId: string) => {
      setAnswers((current) => current.filter((answer) => answer.userId !== authorId));
      void loadAnswers();
    },
    [loadAnswers]
  );

  return { question, answers, loading, error, answersLoading, answersError, refreshing, reload, reloadAnswers, refresh, loadAnswers, hideAuthor };
}
