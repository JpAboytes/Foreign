import { useCallback, useRef, useState } from 'react';
import { Alert } from '../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { ObjectionableContentError } from '../utils/contentFilter';
import { getPostComments, addComment, Comment } from '../services/commentService';
import { getBlockedIds } from '../services/moderationService';
import { UserProfile } from '../services/userService';
import { logError } from '../services/monitoring';

/** Respuestas de una postal. `uid` y `profile` son siempre de quien tiene la sesión. */
export function useComments(postId: string | undefined, uid: string | undefined, profile: UserProfile | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  const loadComments = useCallback(async () => {
    if (!postId || !uid) return;
    try {
      setComments(await getPostComments(postId, await getBlockedIds(uid)));
      setError(null);
    } catch (e) {
      logError('Error al cargar las respuestas', e);
      setError('No pudimos cargar las respuestas.');
    } finally {
      setLoading(false);
    }
  }, [postId, uid]);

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
      const id = await addComment(postId, { text, user });
      setComments((prev) => [...prev, { id, text, created_at: new Date().toISOString(), user }]);
    } catch (e) {
      setNewComment(text);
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
    setComments((prev) => prev.filter((comment) => comment.user.id !== authorId));
  }, []);

  return { comments, newComment, loading, error, setNewComment, reload, handleAddComment, hideAuthor };
}
