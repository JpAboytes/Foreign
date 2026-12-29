import { useCallback, useRef, useState } from 'react';
import { Alert } from '../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { ObjectionableContentError } from '../utils/contentFilter';
import { getPostComments, addComment, Comment } from '../services/commentService';
import { getBlockedIds } from '../services/moderationService';
import { UserProfile } from '../services/userService';
import { logError } from '../services/monitoring';
import { useRetryId } from './useRetryId';

/** Respuestas de una postal. `uid` y `profile` son siempre de quien tiene la sesión. */
export function useComments(postId: string | undefined, uid: string | undefined, profile: UserProfile | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const retry = useRetryId();
  // Solo cuenta la última lectura: una respuesta lenta no pisa a la nueva.
  const lastLoad = useRef(0);
  const reading = useRef(false);

  const loadComments = useCallback(async () => {
    if (!postId || !uid) return;
    const request = ++lastLoad.current;
    reading.current = true;
    try {
      const loaded = await getPostComments(postId, await getBlockedIds(uid));
      if (request !== lastLoad.current) return;
      setComments(loaded);
      setError(null);
    } catch (e) {
      logError('Error al cargar las respuestas', e);
      if (request !== lastLoad.current) return;
      setError('No pudimos cargar las respuestas.');
    }
    reading.current = false;
    setLoading(false);
  }, [postId, uid]);

  // Lo que se estaba leyendo es de antes del cambio y lo desharía: se vuelve a pedir.
  const change = useCallback(
    (update: (prev: Comment[]) => Comment[]) => {
      setComments(update);
      if (reading.current) void loadComments();
    },
    [loadComments]
  );

  // También al volver: pudo bloquear a alguien en su perfil.
  useFocusEffect(
    useCallback(() => {
      loadComments();
    }, [loadComments])
  );

  const reload = () => {
    setLoading(true);
    return loadComments();
  };

  // El aviso al autor de la postal lo crea un trigger en la base.
  const handleAddComment = async () => {
    const text = newComment.trim();
    if (!text || !postId || !uid || sending.current) return;
    const user = { id: uid, name: profile?.name || 'Usuario', photo: profile?.photo || undefined };

    sending.current = true;
    setNewComment('');
    try {
      const id = await addComment(postId, { text, user }, retry.idFor(uid, postId, text));
      retry.clear();
      // Al reintentar, una recarga pudo haberla traído ya.
      change((prev) =>
        prev.some((comment) => comment.id === id)
          ? prev
          : [...prev, { id, text, created_at: new Date().toISOString(), user }]
      );
    } catch (e) {
      // Si mientras tanto empezó a escribir otra cosa, se queda junto a lo que no salió.
      setNewComment((current) => (current ? `${text}\n${current}` : text));
      if (e instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', e.message);
        return;
      }
      logError('Error al contestar la postal', e);
      Alert.alert('No se pudo enviar', 'Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      sending.current = false;
    }
  };

  const hideAuthor = useCallback((authorId: string) => {
    change((prev) => prev.filter((comment) => comment.user.id !== authorId));
  }, [change]);

  return { comments, newComment, loading, error, setNewComment, reload, handleAddComment, hideAuthor };
}
