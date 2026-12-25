import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../services/analyticsService';
import { ForumCursor, ForumQuestion, getQuestionDetail, searchQuestions } from '../services/forumService';
import { excludeBlocked } from '../services/moderationService';
import { logError } from '../services/monitoring';
import { useBlockedIds } from './useBlockedIds';

const TYPING_DELAY = 300;
/** Una búsqueda cuenta en analítica cuando sus resultados llevan este tiempo en pantalla o se abre uno. */
const SEARCH_SETTLED = 1500;
const MIN_LETTERS = 2;

type Filter = { term: string; category: string | null };

/** Lo que se busca: vacío mientras no haya dos letras. */
const searchable = (text: string): string => {
  const term = text.trim();
  return [...term].length < MIN_LETTERS ? '' : term;
};

/** Texto de búsqueda después de una pausa al escribir; al borrarlo cambia de inmediato. */
function useSettledTerm(search: string): string {
  const target = searchable(search);
  const [settled, setSettled] = useState(target);
  useEffect(() => {
    if (!target) {
      setSettled('');
      return;
    }
    const timer = setTimeout(() => setSettled(target), TYPING_DELAY);
    return () => clearTimeout(timer);
  }, [target]);
  return target && settled;
}

/**
 * Preguntas del foro por páginas, con categoría y búsqueda.
 * - `shown` es el filtro de las preguntas en pantalla: mientras llega otro se quedan las anteriores (`stale`).
 * - `loading` es la carga sin nada que mostrar.
 */
export function useForumQuestions(userId: string | null | undefined, category: string | null, search: string) {
  const term = useSettledTerm(search);
  const { blockedIds, addBlocked, ready } = useBlockedIds(userId);
  const [questions, setQuestions] = useState<ForumQuestion[]>([]);
  const [shown, setShown] = useState<Filter | null>(null);
  const [next, setNext] = useState<ForumCursor | null>(null);
  const [fetching, setFetching] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Solo cuenta la última petición: una respuesta vieja no reemplaza a una nueva.
  const request = useRef(0);
  const morePending = useRef(false);
  const shownRef = useRef<Filter | null>(null);
  const searchPending = useRef<(() => void) | null>(null);
  const openPending = useRef(false);

  const blockedKey = [...blockedIds].sort().join();

  // Al bloquear o desbloquear se vuelve a pedir: un resultado puede coincidir solo por una respuesta de esa persona.
  useEffect(() => {
    if (!userId || !ready) return;
    const id = ++request.current;
    // Actualizar la misma lista no es otra búsqueda.
    const sameFilter = shownRef.current?.term === term && shownRef.current.category === category;
    morePending.current = false;
    setLoadingMore(false);
    setMoreError(false);
    setError(null);
    setFetching(true);

    searchQuestions({ query: term, category })
      .then((page) => {
        if (id !== request.current) return;
        shownRef.current = { term, category };
        setShown(shownRef.current);
        setQuestions(page.questions);
        setNext(page.next);
        if (sameFilter) return;
        searchPending.current = null;
        openPending.current = false;
        if (!term) return;
        // Nunca el texto buscado. `more` avisa que hay más resultados que los de la primera página.
        searchPending.current = () => {
          searchPending.current = null;
          void track('forum_search', {
            category: category ?? 'todas',
            results: page.questions.length,
            more: page.next !== null,
          });
        };
        openPending.current = true;
      })
      .catch((e) => {
        if (id !== request.current) return;
        logError('Error al cargar preguntas', e);
        setError('No pudimos cargar las preguntas.');
        // Si solo se estaba actualizando la misma lista, se queda la que había.
        if (sameFilter) return;
        searchPending.current = null;
        openPending.current = false;
        shownRef.current = null;
        setShown(null);
        setQuestions([]);
        setNext(null);
      })
      .finally(() => {
        if (id !== request.current) return;
        setFetching(false);
        setRefreshing(false);
      });
    return () => {
      request.current++;
    };
  }, [userId, ready, term, category, attempt, blockedKey]);

  const loadMore = useCallback(async () => {
    if (!next || !shown || fetching || morePending.current) return;
    const id = request.current;
    morePending.current = true;
    setMoreError(false);
    setLoadingMore(true);
    try {
      const page = await searchQuestions({ query: shown.term, category: shown.category, after: next });
      if (id !== request.current) return;
      setQuestions((current) => [...current, ...page.questions]);
      setNext(page.next);
    } catch (e) {
      if (id !== request.current) return;
      logError('Error al cargar más preguntas', e);
      setMoreError(true);
    } finally {
      if (id === request.current) {
        morePending.current = false;
        setLoadingMore(false);
      }
    }
  }, [next, shown, fetching]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  /** Vuelve a contar las respuestas de una pregunta que se abrió, sin recargar la lista. */
  const syncAnswers = useCallback(async (questionId: string) => {
    try {
      const fresh = await getQuestionDetail(questionId);
      if (!fresh) return;
      setQuestions((current) =>
        current.map((q) => (q.id === questionId ? { ...q, answerCount: fresh.answerCount } : q))
      );
    } catch (e) {
      logError('Error al actualizar el número de respuestas', e);
    }
  }, []);

  /** Al abrir una pregunta. Cuenta una vez por búsqueda. */
  const trackOpen = useCallback(() => {
    if (!openPending.current) return;
    openPending.current = false;
    searchPending.current?.();
    void track('forum_search_open', { category: shownRef.current?.category ?? 'todas' });
  }, []);

  const visible = useMemo(() => excludeBlocked(questions, blockedIds, (q) => q.user.id), [questions, blockedIds]);
  const stale = !!shown && (shown.term !== searchable(search) || shown.category !== category);

  // Seguir escribiendo detiene el conteo: no se miden las palabras a medias.
  useEffect(() => {
    if (!shown?.term || stale) return;
    const timer = setTimeout(() => searchPending.current?.(), SEARCH_SETTLED);
    return () => clearTimeout(timer);
  }, [shown, stale]);

  return {
    questions: visible,
    shown,
    stale,
    loading: fetching && !shown,
    refreshing,
    error,
    hasMore: next !== null,
    loadingMore,
    moreError,
    loadMore,
    reload,
    refresh,
    addBlocked,
    syncAnswers,
    trackOpen,
  };
}
