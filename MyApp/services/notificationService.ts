import { supabase } from './supabase/client';
import { excludeBlocked, getBlockedIds } from './moderationService';

import { logError } from './monitoring';
export type NotificationType =
  | 'message'
  | 'chat_message'
  | 'post_like'
  | 'post_comment'
  | 'forum_question_like'
  | 'forum_question_comment'
  | 'forum_answer_like'
  | 'forum_answer_comment'
  | 'friend_request'
  | 'friend_accepted'
  | 'raite_request'
  | 'raite_accepted'
  | 'raite_cancelled'
  | 'raite_seat_requested'
  | 'raite_seat_accepted'
  | 'raite_seat_rejected'
  | 'raite_seat_cancelled'
  | 'raite_trip_cancelled'
  | 'plan_created'
  | 'plan_joined'
  | 'plan_updated'
  | 'plan_cancelled'
  | 'plan_reminder'
  | 'plan_message'
  | 'university_request'
  | 'university_approved'
  | 'university_rejected'
  | 'university_expiring'
  | 'report_created';

export interface Notification {
  id: string;
  type: NotificationType;
  fromUserId: string;
  fromUserName: string;
  fromUserPhoto?: string;
  toUserId: string;
  contentId: string; // ID del post, pregunta, respuesta o sesión de chat
  contentText?: string; // Texto breve del contenido
  timestamp: number;
  read: boolean;
  relatedContentId?: string; // Para respuestas dentro de preguntas
  count?: number; // Para notificaciones agrupadas
  senders?: { id: string; name: string; photo?: string }[];
}

const NOTIFICATION_SELECT =
  'id, user_id, from_user_id, type, content_id, content_text, related_content_id, read, created_at, sender:profiles!notifications_from_user_id_fkey(name, photo_url)';

type NotificationRow = {
  id: string;
  user_id: string;
  from_user_id: string;
  type: string;
  content_id: string | null;
  content_text: string | null;
  related_content_id: string | null;
  read: boolean;
  created_at: string;
  sender: { name: string; photo_url: string | null } | null;
};

const toNotification = (row: NotificationRow): Notification => ({
  id: row.id,
  type: row.type as NotificationType,
  fromUserId: row.from_user_id,
  fromUserName: row.sender?.name || 'Usuario',
  fromUserPhoto: row.sender?.photo_url ?? undefined,
  toUserId: row.user_id,
  contentId: row.content_id ?? '',
  contentText: row.content_text ?? undefined,
  timestamp: new Date(row.created_at).getTime(),
  read: row.read,
  relatedContentId: row.related_content_id ?? undefined,
});

// Los avisos los crea solo la base de datos (triggers y funciones security definer);
// el cliente no tiene permiso de insertar en notifications.

const NOTIFICATION_LIMIT = 200;

// Notificaciones del usuario, las más recientes primero; de los mensajes de chat, solo las no leídas. La base ya no avisa entre
// personas con bloqueo; aquí se quitan los avisos anteriores al bloqueo. Los reportes sí llegan siempre a los administradores.
export const getNotifications = async (userId: string): Promise<Notification[]> => {
  const latest = () =>
    supabase
      .from('notifications')
      .select(NOTIFICATION_SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(NOTIFICATION_LIMIT);
  // Cada mensaje de chat crea un aviso: con un solo tope, una plática larga dejaba fuera a todos los demás.
  const [others, unreadChat, blockedIds] = await Promise.all([
    latest().neq('type', 'chat_message'),
    latest().eq('type', 'chat_message').eq('read', false),
    getBlockedIds(userId),
  ]);
  const error = others.error ?? unreadChat.error;
  if (error) {
    logError('Error al obtener notificaciones', error);
    throw error;
  }
  const list = ([...(others.data ?? []), ...(unreadChat.data ?? [])] as unknown as NotificationRow[])
    .map(toNotification)
    .sort((a, b) => b.timestamp - a.timestamp);
  return excludeBlocked(list, blockedIds, (n) => (n.type === 'report_created' ? '' : n.fromUserId));
};

// Escucha cambios en las notificaciones del usuario. Devuelve la función de limpieza,
// que debe llamarse en el cleanup del useEffect para cerrar el canal.
// Realtime no reenvía lo ocurrido sin conexión: `onChange` también corre en cada (re)unión.
export const subscribeToNotifications = (userId: string, onChange: () => void): (() => void) => {
  let active = true;
  const notify = () => {
    if (active) onChange();
  };
  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      notify
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') notify();
    });
  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
};

export const markNotificationRead = async (notificationId: string): Promise<void> => {
  const { error } = await supabase.from('notifications').update({ read: true }).eq('id', notificationId);
  if (error) {
    logError('Error al marcar notificación como leída', error);
    throw error;
  }
};

export const markAllNotificationsRead = async (userId: string): Promise<void> => {
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
    .eq('read', false);
  if (error) {
    logError('Error al marcar notificaciones como leídas', error);
    throw error;
  }
};

// Marca como leídas las notificaciones de mensajes de una sesión de chat
// (para llamarla al abrir el chat).
export const markChatNotificationsRead = async (userId: string, sessionId: string): Promise<void> => {
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
    .eq('type', 'chat_message')
    .eq('content_id', sessionId)
    .eq('read', false);
  if (error) {
    logError('Error al marcar mensajes como leídos', error);
    throw error;
  }
};
