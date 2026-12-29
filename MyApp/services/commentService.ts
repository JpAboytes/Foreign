import { supabase } from './supabase/client';
import { excludeBlocked } from './moderationService';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';

import { logError } from './monitoring';
import { isAlreadySaved } from '../utils/dbError';
// Interfaces
export interface Comment {
  id?: string;
  text: string;
  created_at: any;
  user: {
    id: string;
    name: string;
    photo?: string;
  };
}

type CommentRow = {
  id: string;
  text: string;
  created_at: string;
  author: { id: string; name: string; photo_url: string | null };
};

const toComment = (row: CommentRow): Comment => ({
  id: row.id,
  text: row.text,
  created_at: row.created_at,
  user: {
    id: row.author.id,
    name: row.author.name || 'Usuario',
    photo: row.author.photo_url || undefined,
  },
});

const COMMENT_SELECT = 'id, text, created_at, author:profiles!comments_user_id_fkey!inner(id, name, photo_url)';

// Obtener comentarios de una publicación, del más viejo al más nuevo
// `blockedIds`: autores bloqueados por el usuario, cuyos comentarios se ocultan.
export const getPostComments = async (postId: string, blockedIds: string[] = []): Promise<Comment[]> => {
  const { data, error } = await supabase
    .from('comments')
    .select(COMMENT_SELECT)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) {
    logError("Error getting comments for post", error);
    throw error;
  }
  return excludeBlocked((data as unknown as CommentRow[]).map(toComment), blockedIds, (c) => c.user.id);
};

// Añadir un comentario. La notificación al autor del post la crea un trigger.
// Con `id` se puede reintentar sin duplicarlo.
export const addComment = async (
  postId: string,
  comment: Omit<Comment, 'id' | 'created_at'>,
  id?: string
): Promise<string> => {
  assertCleanContent(comment.text);
  const { data, error } = await supabase
    .from('comments')
    .insert({ ...(id ? { id } : {}), post_id: postId, user_id: comment.user.id, text: comment.text })
    .select('id')
    .single();
  // Ese mismo comentario ya había llegado en un intento anterior.
  if (id && isAlreadySaved(error)) return id;
  if (error) {
    logError("Error adding comment to post", error);
    throw mapServerContentError(error);
  }
  return data.id;
};

// Eliminar un comentario (RLS: solo el autor o un admin)
export const deleteComment = async (_postId: string, commentId: string): Promise<void> => {
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) {
    logError("Error deleting comment", error);
    throw error;
  }
};
