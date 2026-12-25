import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Post, getPostById } from '../services/postService';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/**
 * Una postal por su id. `post` queda en null sin `error` si la borraron o si su autor está bloqueado.
 * Se vuelve a leer al regresar a la pantalla (pudo bloquear al autor en su perfil), sin mostrar la carga.
 */
export function usePost(postId: string | undefined, userId: string | undefined) {
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [loaded, blockedIds] = await Promise.all([
        postId ? getPostById(postId) : Promise.resolve(null),
        getBlockedIds(userId),
      ]);
      setPost(loaded && !blockedIds.includes(loaded.userId) ? loaded : null);
      setError(null);
    } catch (e) {
      logError('Error al cargar la postal', e);
      setError('No pudimos cargar la postal.');
    } finally {
      setLoading(false);
    }
  }, [postId, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const reload = () => {
    setLoading(true);
    return load();
  };

  return { post, loading, error, reload };
}
