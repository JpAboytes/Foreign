// Avisos de raites programados. Su texto completo viene en contentText y contentId es el raite.
export const isRaiteTripNotification = (type: string): boolean =>
  type.startsWith('raite_seat_') || type === 'raite_trip_cancelled';

// Las cancelaciones son avisos del sistema: el remitente guardado es quien las recibe, no quien canceló.
export const isRaiteSystemNotification = (type: string): boolean =>
  type === 'raite_seat_cancelled' || type === 'raite_trip_cancelled';

/** A dónde lleva un aviso de planes. */
export const planNotificationPath = (type: string) =>
  type === 'plan_message' ? ('/extra/planChat' as const) : ('/extra/planDetail' as const);

// Avisos de planes. Su texto completo viene en contentText y contentId es el plan.
export const isPlanNotification = (type: string): boolean => type.startsWith('plan_');

// Solo publicar y sumarse van a nombre de alguien; los demás son avisos del sistema.
export const isPlanSystemNotification = (type: string): boolean =>
  isPlanNotification(type) && type !== 'plan_created' && type !== 'plan_joined';

// Avisos de universidades: todos son del sistema. contentId es la solicitud, salvo en el de vencimiento.
export const isUniversityNotification = (type: string): boolean => type.startsWith('university_');

/** A dónde lleva un aviso de universidades; null si no abre nada. */
export const universityNotificationPath = (type: string) => {
  if (type === 'university_approved') return '/(drawer)/(tabs)/profile' as const;
  if (type === 'university_rejected') return '/extra/universityRequest' as const;
  if (type === 'university_expiring') return '/extra/verifyUniversity' as const;
  return null;
};

type PersonRoute =
  | { pathname: '/extra/friendProfile'; params: { uid: string } }
  | { pathname: '/extra/chat'; params: { friendId: string } };

/** A dónde lleva un aviso de amistad (el perfil, donde se acepta) o de «Pedir raite» aceptado (el chat); null si es otro. */
export const personNotificationRoute = (type: string, fromUserId: string | undefined): PersonRoute | null => {
  if (!fromUserId) return null;
  if (type === 'friend_request' || type === 'friend_accepted') {
    return { pathname: '/extra/friendProfile', params: { uid: fromUserId } };
  }
  if (type === 'raite_accepted') return { pathname: '/extra/chat', params: { friendId: fromUserId } };
  return null;
};

type NotificationText = {
  type: string;
  senders?: { name: string }[];
  fromUserName?: string;
  userName?: string;
  contentText?: string;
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
  friend_request: ['te ha enviado una solicitud de amistad', 'te han enviado una solicitud de amistad'],
  friend_accepted: ['ha aceptado tu solicitud de amistad', 'han aceptado tu solicitud de amistad'],
  raite_accepted: ['ha aceptado tu solicitud de raite', 'han aceptado tu solicitud de raite'],
};

/** Quién hizo algo (`name`, va resaltado) y qué hizo. Sin `name`, `action` es la frase completa. */
export const notificationText = (item: NotificationText): { name?: string; action: string } => {
  const name = item.senders?.[0]?.name || item.fromUserName || item.userName || 'Usuario';

  if (item.type === 'report_created') return { action: 'Nuevo reporte por revisar' };
  if (item.type === 'raite_request') return { name, action: 'te ha solicitado un raite' };
  if (isRaiteTripNotification(item.type)) {
    const others = item.type === 'raite_seat_requested' ? (item.senders?.length ?? 1) - 1 : 0;
    // El texto completo lo escribe la base de datos; solo se arma aquí cuando pidieron varias personas.
    if (others > 0) return { name, action: `y ${others} más pidieron lugar en tu raite` };
    return { action: item.contentText || 'Hay novedades en un raite' };
  }
  if (isPlanNotification(item.type)) {
    const others = item.type === 'plan_joined' ? (item.senders?.length ?? 1) - 1 : 0;
    if (others > 0) return { name, action: `y ${others} más se sumaron a tu plan` };
    return { action: item.contentText || 'Hay novedades en un plan' };
  }
  if (item.type === 'university_request') return { action: 'Nueva universidad por revisar' };
  if (item.type === 'university_rejected') return { action: 'No pudimos agregar tu universidad. Toca para ver el motivo.' };
  if (isUniversityNotification(item.type)) return { action: item.contentText || 'Hay novedades sobre tu universidad' };
  if (item.type === 'message') {
    const unread = item.unreadCount ?? 1;
    return { name, action: `te ha enviado ${unread > 1 ? `${unread} mensajes` : 'un mensaje'}` };
  }

  const action = ACTIONS[item.type];
  if (!action) return { action: 'Nueva notificación' };
  const others = (item.senders?.length || item.count || 1) - 1;
  return { name, action: others > 0 ? `y ${others} más ${action[1]}` : action[0] };
};
