type NotificationText = {
  type: string;
  senders?: { name: string }[];
  fromUserName?: string;
  userName?: string;
  /** Cuántas personas hicieron lo mismo. */
  count?: number;
  unreadCount?: number;
};

/** [una persona, varias] */
const ACTIONS: Record<string, [string, string]> = {
  post_like: ['ha dado like a tu publicación', 'han dado like a tu publicación'],
  post_comment: ['ha comentado en tu publicación', 'han comentado en tu publicación'],
  forum_question_like: ['ha dado like a tu pregunta', 'han dado like a tu pregunta'],
  forum_question_comment: ['ha respondido a tu pregunta', 'han respondido a tu pregunta'],
  forum_answer_like: ['ha dado like a tu respuesta', 'han dado like a tu respuesta'],
  forum_answer_comment: ['ha comentado en una respuesta en tu post', 'han comentado en una respuesta en tu post'],
};

/** Quién hizo algo (`name`, va resaltado) y qué hizo. Sin `name`, `action` es la frase completa. */
export const notificationText = (item: NotificationText): { name?: string; action: string } => {
  const name = item.senders?.[0]?.name || item.fromUserName || item.userName || 'Usuario';

  if (item.type === 'report_created') return { action: 'Nuevo reporte por revisar' };
  if (item.type === 'raite_request') return { name, action: 'te ha solicitado un raite' };
  if (item.type === 'message') {
    const unread = item.unreadCount ?? 1;
    return { name, action: `te ha enviado ${unread > 1 ? `${unread} mensajes` : 'un mensaje'}` };
  }

  const action = ACTIONS[item.type];
  if (!action) return { action: 'Nueva notificación' };
  const others = (item.senders?.length || item.count || 1) - 1;
  return { name, action: others > 0 ? `y ${others} más ${action[1]}` : action[0] };
};
