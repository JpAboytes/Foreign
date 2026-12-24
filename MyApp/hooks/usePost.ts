import { useCallback, useEffect, useState } from 'react';
import { Post, getPostById } from '../services/postService';
import { getBlockedIds } from '../services/moderationService';
import { logError } from '../services/monitoring';

/** Una postal por su id. `post` queda en null sin `error` si la borraron o si su autor está bloqueado. */
export function usePost(postId: string | undefined, userId: string | undefined) {
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [loaded, blockedIds] = await Promise.all([
          postId ? getPostById(postId) : Promise.resolve(null),
          getBlockedIds(userId),
        ]);
        if (active) setPost(loaded && !blockedIds.includes(loaded.userId) ? loaded : null);
      } catch (e) {
        logError('Error al cargar la postal', e);
        if (active) setError('No pudimos cargar la postal.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [postId, userId, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { post, loading, error, reload };
}
