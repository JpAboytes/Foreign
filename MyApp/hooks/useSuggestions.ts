import { useCallback, useRef, useState } from 'react';
import { Alert } from '../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { useUser } from '../context/UserContext';
import { Suggestion, getSuggestions } from '../services/suggestionService';
import { sendFriendRequest } from '../services/profileService';

export type RequestStatus = 'sending' | 'sent';

/**
 * Sugerencias de «Foráneos como tú». Se actualizan al volver a la pantalla (pudo bloquear, agregar o
 * completar su perfil en otra) sin mostrar otra vez el estado de carga.
 */
export function useSuggestions(limit?: number) {
  const { user, userProfile } = useUser();
  const userId = user?.id;
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [requests, setRequests] = useState<Record<string, RequestStatus>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastRequest = useRef(0);
  // Última lista pedida al enviarse cada solicitud: esa y las anteriores todavía pueden traer a la persona.
  const sentAt = useRef(new Map<string, number>());

  const refresh = useCallback(async () => {
    if (!userId) return;
    const request = ++lastRequest.current;
    try {
      const result = await getSuggestions(limit);
      if (request !== lastRequest.current) return;
      setSuggestions(result);
      // La base no sugiere a quien ya tiene solicitud: si vuelve a salir, la rechazaron o se retiró.
      setRequests((prev) => {
        const listed = new Set(result.map((person) => person.id));
        return Object.fromEntries(
          Object.entries(prev).filter(
            ([id, status]) => status === 'sending' || !listed.has(id) || request <= (sentAt.current.get(id) ?? 0)
          )
        );
      });
      setError(null);
    } catch {
      if (request !== lastRequest.current) return;
      setError('No pudimos cargar las sugerencias.');
    }
    setLoading(false);
  }, [userId, limit]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    return refresh();
  }, [refresh]);

  const add = useCallback(
    async (personId: string) => {
      if (!userId) return;
      setRequests((prev) => ({ ...prev, [personId]: 'sending' }));
      try {
        await sendFriendRequest(userId, personId);
      } catch (e) {
        setRequests(({ [personId]: _failed, ...rest }) => rest);
        if ((e as { code?: string })?.code === '23505') {
          // Puede ser suya y faltar tu respuesta. La base ya no la sugiere: al actualizar sale de la lista.
          Alert.alert('Solicitud pendiente', 'Ya hay una solicitud entre ustedes. Revísala en «Solicitudes de amistad».');
          await refresh();
        } else {
          Alert.alert('Error', 'No pudimos enviar la solicitud. Intenta de nuevo.');
        }
        return;
      }
      sentAt.current.set(personId, lastRequest.current);
      setRequests((prev) => ({ ...prev, [personId]: 'sent' }));
    },
    [userId, refresh]
  );

  // Con esto vacío la base no tiene con qué comparar.
  const profileIncomplete =
    !userProfile?.campusId || !userProfile.originState || !userProfile.interests?.length;

  return { suggestions, requests, loading, error, profileIncomplete, refresh, reload, add };
}
