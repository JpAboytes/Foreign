import { useState, useEffect, useCallback, useRef } from 'react';
import { getCurrentUser } from '../services/auth';
import { FriendSearchUser, getFriendSearchOverview } from '../services/profileService';
import { logError } from '../services/monitoring';

export type Relation = 'none' | 'sent' | 'friend';

const withId = (ids: string[], id: string, included: boolean) => {
  const others = ids.filter((other) => other !== id);
  return included ? [...others, id] : others;
};

/**
 * Usuarios, amigos y solicitudes pendientes para la pantalla de solicitudes de amistad.
 * `fetchUsers` actualiza los datos sin mostrar el estado de carga (tras enviar, aceptar o rechazar,
 * o al hacer pull-to-refresh) y devuelve false si no se pudo; `reload` es el reintento con estado de carga.
 * `setRelation` cambia a una persona en cuanto se guarda lo que hiciste, sin esperar a la lista.
 */
export function useFriendSearch() {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [users, setUsers] = useState<FriendSearchUser[]>([]);
  const [friends, setFriends] = useState<string[]>([]);
  const [pendingRequests, setPendingRequests] = useState<string[]>([]);
  const [sentRequests, setSentRequests] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Solo cuenta la última lista pedida: una anterior regresaría «Agregar» a quien ya le mandaste solicitud.
  const lastRequest = useRef(0);

  const fetchUsers = useCallback(async (): Promise<boolean> => {
    if (!currentUserId) return true;
    const request = ++lastRequest.current;
    try {
      const overview = await getFriendSearchOverview(currentUserId);
      if (request !== lastRequest.current) return true;
      setUsers(overview.users);
      setFriends(overview.friends);
      setPendingRequests(overview.pendingRequests);
      setSentRequests(overview.sentRequests);
      setError(null);
      return true;
    } catch (e) {
      logError('Error al obtener usuarios', e);
      if (request !== lastRequest.current) return true;
      setError('No pudimos cargar los usuarios.');
      return false;
    }
  }, [currentUserId]);

  const setRelation = useCallback((userId: string, relation: Relation) => {
    // Una lista pedida antes de este cambio puede no traerlo.
    lastRequest.current += 1;
    setFriends((ids) => withId(ids, userId, relation === 'friend'));
    setSentRequests((ids) => withId(ids, userId, relation === 'sent'));
    setPendingRequests((ids) => withId(ids, userId, false));
  }, []);

  // Usuario de la sesión
  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        setCurrentUserId(user?.id ?? null);
        if (!user) setLoading(false);
      })
      .catch((e) => {
        logError('Error al obtener la sesión', e);
        if (!active) return;
        setError('No pudimos cargar los usuarios.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  // Carga inicial (y reintentos)
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    fetchUsers().finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [currentUserId, fetchUsers, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  return { currentUserId, users, friends, pendingRequests, sentRequests, loading, error, fetchUsers, reload, setRelation };
}
