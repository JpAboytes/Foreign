import { useCallback, useState } from 'react';
import { Post, getPostsByFriends, getPostsByUniversity } from '../services/postService';
import { getFriendIds } from '../services/profileService';
import { getBlockedIds } from '../services/moderationService';
import { UserProfile } from '../services/userService';
import { logError } from '../services/monitoring';
import { mergePosts } from '../utils/itinerary';

/** Postales del inicio: las de tu uni, las de tus amigos y las tuyas, sin repetir y de la más nueva a la más vieja. */
export function usePosts(currentUser: UserProfile | null) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const uid = currentUser?.uid;
  const university = currentUser?.university;

  const fetchPosts = useCallback(async () => {
    if (!uid) return;
    try {
      const [byUniversity, friendIds, blockedIds] = await Promise.all([
        university ? getPostsByUniversity(university) : Promise.resolve([]),
        getFriendIds(uid),
        getBlockedIds(uid),
      ]);
      const byFriends = await getPostsByFriends([...friendIds, uid]);
      setPosts(mergePosts(byUniversity, byFriends).filter((post) => !blockedIds.includes(post.userId)));
      setError(null);
    } catch (e) {
      logError('Error al cargar las postales', e);
      setError('No pudimos cargar las postales.');
    } finally {
      setLoading(false);
    }
  }, [uid, university]);

  const refreshPosts = async () => {
    setRefreshing(true);
    await fetchPosts();
    setRefreshing(false);
  };

  const reload = () => {
    setError(null);
    setLoading(true);
    return fetchPosts();
  };

  return { posts, refreshing, loading, error, fetchPosts, reload, refreshPosts };
}
