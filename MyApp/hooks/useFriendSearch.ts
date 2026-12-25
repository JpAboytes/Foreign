import { useState, useEffect, useCallback } from 'react';
import { getCurrentUser } from '../services/auth';
import { FriendSearchUser, getFriendSearchOverview } from '../services/profileService';
import { logError } from '../services/monitoring';

/**
 * Usuarios, amigos y solicitudes pendientes para la pantalla de solicitudes de amistad.
 * `fetchUsers` actualiza los datos sin mostrar el estado de carga (tras enviar, aceptar o rechazar,
 * o al hacer pull-to-refresh); `reload` es el reintento con estado de carga.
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

  const fetchUsers = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const overview = await getFriendSearchOverview(currentUserId);
      setUsers(overview.users);
      setFriends(overview.friends);
      setPendingRequests(overview.pendingRequests);
      setSentRequests(overview.sentRequests);
      setError(null);
    } catch (e) {
      logError('Error al obtener usuarios', e);
      setError('No pudimos cargar los usuarios.');
    }
  }, [currentUserId]);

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

  return { currentUserId, users, friends, pendingRequests, sentRequests, loading, error, fetchUsers, reload };
}
