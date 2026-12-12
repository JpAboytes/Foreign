import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { ObjectionableContentError } from '../utils/contentFilter';
import {
  getPostComments,
  addComment,
  deleteComment,
  Comment
} from '../services/commentService';
import { getBlockedIds } from '../services/moderationService';
import { UserProfile } from '../services/userService';

import { logError } from '../services/monitoring';
// currentUser es siempre el usuario de la sesión (no el perfil que se está viendo).
export function useComments(postId: string | null, currentUser: UserProfile | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(false);

  // Cargar comentarios cuando cambia el post seleccionado
  useEffect(() => {
    if (postId) {
      loadComments();
    } else {
      setComments([]);
    }
  }, [postId]);

  // Cargar comentarios
  const loadComments = async () => {
    if (!postId) return;
    
    setLoading(true);
    try {
      // Si falla la lista de bloqueados, se muestran los comentarios sin filtrar antes que ninguno.
      const blockedIds = currentUser?.uid ? await getBlockedIds(currentUser.uid).catch(() => []) : [];
      const fetchedComments = await getPostComments(postId, blockedIds);
      setComments(fetchedComments);
    } catch (error) {
      logError('Error loading comments', error);
    } finally {
      setLoading(false);
    }
  };

  // Añadir comentario
  // La notificación al autor del post la crea un trigger en la base de datos.
  const handleAddComment = async (_postOwnerId?: string) => {
    if (!newComment.trim() || !postId || !currentUser?.uid) return;
    
    try {
      const commentData = {
        text: newComment.trim(),
        user: {
          id: currentUser.uid,
          name: currentUser.name || 'Usuario',
          image: currentUser.photo ? { uri: currentUser.photo } : require('../assets/images/img7.jpg')
        }
      };
      
      const commentId = await addComment(postId, commentData);
      
      // Actualizar UI localmente
      setComments(prev => [{
        id: commentId,
        text: newComment.trim(),
        created_at: new Date(),
        user: commentData.user
      }, ...prev]);
      
      setNewComment('');
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      logError('Error adding comment', error);
    }
  };

  // Eliminar comentario
  const handleDeleteComment = async (commentId: string) => {
    if (!postId) return;
    
    try {
      await deleteComment(postId, commentId);
      setComments(prev => prev.filter(c => c.id !== commentId));
    } catch (error) {
      logError('Error deleting comment', error);
    }
  };

  return {
    comments,
    newComment,
    loading,
    setNewComment,
    handleAddComment,
    handleDeleteComment
  };
}