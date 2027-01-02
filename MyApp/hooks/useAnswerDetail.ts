import { useState, useEffect, useCallback, useRef } from 'react';
import { ForumAnswer, ForumComment, getAnswer, getAnswerComments } from '../services/forumService';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Respuesta del foro y sus comentarios.
 * - `loading`/`error`: carga de la respuesta (pantalla completa). `reload` repite ambas cargas.
 * - `commentsLoading`/`commentsError`: carga de los comentarios. `loadComments` los recarga sin estado de carga.
 * - `hideAuthor` quita los comentarios de quien se acaba de bloquear sin esperar a la lista.
 */
export function useAnswerDetail(answerId?: string, userId?: string) {
  const [answer, setAnswer] = useState<ForumAnswer | null>(null);
  const [isLiked, setIsLiked] = useState(false);
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Solo cuenta la última lectura: una anterior quitaría lo que acabas de mandar o regresaría a quien bloqueaste.
  const lastLoad = useRef(0);

  const loadComments = useCallback(async () => {
    if (!answerId) return;
    const request = ++lastLoad.current;
    try {
      // Si falla, falla la carga: sin los bloqueos saldrían los comentarios de quien bloqueaste.
      const blockedIds = userId ? await getBlockedIds(userId) : [];
      const loaded = await getAnswerComments(answerId, blockedIds);
      if (request !== lastLoad.current) return;
      setComments(loaded);
      setCommentsError(null);
    } catch (e) {
      logError('Error al obtener comentarios', e);
      if (request !== lastLoad.current) return;
      setCommentsError('No pudimos cargar los comentarios.');
    }
    setCommentsLoading(false);
    setRefreshing(false);
  }, [answerId, userId]);

  useEffect(() => {
    if (!answerId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    getAnswer(answerId, userId)
      .then((loaded) => {
        if (!active) return;
        setAnswer(loaded);
        setIsLiked(!!loaded?.likedByMe);
      })
      .catch((e) => {
        logError('Error al obtener respuesta', e);
        if (active) setError('No pudimos cargar la respuesta.');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [answerId, userId, attempt]);

  useEffect(() => {
    loadComments();
  }, [loadComments, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setCommentsError(null);
    setLoading(true);
    setCommentsLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  // Reintento solo de los comentarios (con estado de carga)
  const reloadComments = useCallback(() => {
    setCommentsError(null);
    setCommentsLoading(true);
    loadComments();
  }, [loadComments]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    loadComments();
  }, [loadComments]);

  const hideAuthor = useCallback(
    (authorId: string) => {
      setComments((current) => current.filter((comment) => comment.user.id !== authorId));
      void loadComments();
    },
    [loadComments]
  );

  return {
    answer,
    setAnswer,
    isLiked,
    setIsLiked,
    comments,
    loading,
    error,
    commentsLoading,
    commentsError,
    refreshing,
    reload,
    reloadComments,
    refresh,
    loadComments,
    hideAuthor,
  };
}
