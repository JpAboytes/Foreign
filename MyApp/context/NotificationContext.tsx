import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import PushNavigation from '../components/PushNavigation';
import { subscribeToAuthChanges } from '../services/auth';
import {
  configureForegroundHandler,
  registerForPushNotifications,
  silencePushWithoutSession,
} from '../services/pushService';
import {
  Notification,
  NotificationType,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../services/notificationService';

import { logError } from '../services/monitoring';
export type { Notification, NotificationType };

// Para mensajes
export interface MessageNotification {
  chatId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  lastMessage: string;
  unreadCount: number;
  timestamp: number;
}

// Se juntan los avisos del mismo tipo y contenido. En los raites aceptados el contenido es siempre quien lo pidió, así que
// van por persona: cada uno abre el chat de quien aceptó.
const groupKeyOf = ({ type, contentId, fromUserId }: Notification): string =>
  `${type}_${type === 'raite_accepted' ? fromUserId : contentId}`;

// Agrupar notificaciones similares
const groupNotifications = (notifs: Notification[]): Notification[] => {
  const grouped = new Map<string, Notification>();
  
  notifs.forEach(notif => {
    const groupKey = groupKeyOf(notif);
    
    if (grouped.has(groupKey)) {
      // Si ya existe una notificación para este tipo y contentId
      const existing = grouped.get(groupKey)!;
      
      // Asegurarnos de que 'senders' exista y sea un array
      const currentSenders = existing.senders || [];
      
      // Añadir nuevo remitente si no está ya en la lista
      const newSender = { id: notif.fromUserId, name: notif.fromUserName, photo: notif.fromUserPhoto };
      const senderExists = currentSenders.some(sender => sender.id === newSender.id);
      
      grouped.set(groupKey, {
        ...existing,
        count: (existing.count || 1) + 1,
        timestamp: Math.max(existing.timestamp, notif.timestamp), // Usar el timestamp más reciente
        read: existing.read && notif.read, // Marcar como leído solo si todas en el grupo lo están
        senders: senderExists ? currentSenders : [...currentSenders, newSender] // Actualizar lista de remitentes
      });
    } else {
      // Si no existe, añadirla con contador 1 y lista de remitentes inicial
      grouped.set(groupKey, {
        ...notif,
        count: 1,
        senders: [{ id: notif.fromUserId, name: notif.fromUserName, photo: notif.fromUserPhoto }]
      });
    }
  });
  
  return Array.from(grouped.values()).sort((a, b) => b.timestamp - a.timestamp);
};


interface NotificationContextType {
  notifications: Notification[];
  messageNotifications: MessageNotification[];
  hasUnread: boolean;
  /** true hasta la primera carga (con o sin error) del usuario actual */
  loading: boolean;
  /** Mensaje en es-MX si la última carga falló; null si no hay error */
  error: string | null;
  /** Reintenta la carga mostrando el estado de carga */
  reload: () => Promise<void>;
  fetchNotifications: () => Promise<void>;
  /** false si no se pudo guardar; los avisos siguen sin leer */
  markAllAsRead: () => Promise<boolean>;
  markAsRead: (notificationId: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType>({
  notifications: [],
  messageNotifications: [],
  hasUnread: false,
  loading: false,
  error: null,
  reload: async () => {},
  fetchNotifications: async () => {},
  markAllAsRead: async () => false,
  markAsRead: async () => {},
});

export const useNotifications = () => useContext(NotificationContext);

// Mensajes de chat sin leer, agrupados por sesión (vienen como notificaciones chat_message
// que crea el trigger de la tabla messages).
const buildMessageNotifications = (all: Notification[]): MessageNotification[] => {
  const bySession = new Map<string, MessageNotification>();
  // all viene ordenado de más reciente a más antigua
  for (const n of all) {
    if (n.type !== 'chat_message' || n.read) continue;
    const existing = bySession.get(n.contentId);
    if (existing) {
      existing.unreadCount += 1;
    } else {
      bySession.set(n.contentId, {
        chatId: n.contentId,
        userId: n.fromUserId,
        userName: n.fromUserName || 'Usuario',
        userPhoto: n.fromUserPhoto,
        lastMessage: n.contentText || 'Nuevo mensaje',
        unreadCount: 1,
        timestamp: n.timestamp,
      });
    }
  }
  return Array.from(bySession.values()).sort((a, b) => b.timestamp - a.timestamp);
};

export const NotificationProvider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const [userId, setUserId] = useState<string | null>(null);
  const [allNotifications, setAllNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = userId;
  // Cada aviso que cambia pide la lista otra vez, así que puede haber varias cargas en vuelo y llegar en otro orden.
  const requested = useRef(0); // última carga lanzada
  const applied = useRef(0); // carga más nueva cuyo resultado ya se mostró

  const systemNotifications = allNotifications.filter(n => n.type !== 'chat_message');
  const notifications = groupNotifications(systemNotifications);
  const messageNotifications = buildMessageNotifications(allNotifications);
  const hasUnread = systemNotifications.some(n => !n.read) || messageNotifications.length > 0;

  // Recarga las notificaciones del usuario actual
  const fetchNotifications = useCallback(async () => {
    const currentId = userIdRef.current;
    if (!currentId) return;
    const request = ++requested.current;
    try {
      const list = await getNotifications(currentId);
      // Una respuesta vieja no pisa a la nueva: regresaría como nuevos los avisos ya leídos.
      if (userIdRef.current !== currentId || request < applied.current) return;
      applied.current = request;
      setAllNotifications(list);
      setError(null);
    } catch (error) {
      logError('Error al obtener notificaciones', error);
      // Solo cuenta el error de la última carga.
      if (userIdRef.current !== currentId || request !== requested.current) return;
      setError('No pudimos cargar tus notificaciones.');
    }
    setLoading(false);
  }, []);

  // Reintento manual: muestra el estado de carga hasta que termine
  const reload = useCallback(async () => {
    if (!userIdRef.current) return;
    setError(null);
    setLoading(true);
    await fetchNotifications();
  }, [fetchNotifications]);

  // Marcar todas las notificaciones (y mensajes) como leídas
  const markAllAsRead = async () => {
    if (!userId) return false;
    try {
      await markAllNotificationsRead(userId);
      // Actualizar estado local sin esperar a Realtime
      setAllNotifications(prev => prev.map(n => ({ ...n, read: true })));
      return true;
    } catch (error) {
      logError('Error al marcar notificaciones como leídas', error);
      return false;
    }
  };

  // Marcar una notificación específica como leída
  const markAsRead = async (notificationId: string) => {
    try {
      // Abrir el grupo lee todos sus avisos.
      const opened = allNotifications.find(n => n.id === notificationId);
      const ids = allNotifications
        .filter(n => !n.read && opened && groupKeyOf(n) === groupKeyOf(opened))
        .map(n => n.id);
      await Promise.all(ids.map(markNotificationRead));
      setAllNotifications(prev => prev.map(n => (ids.includes(n.id) ? { ...n, read: true } : n)));
    } catch (error) {
      logError('Error al marcar notificación como leída', error);
    }
  };

  // Sesión: sigue al usuario autenticado
  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(user => {
      setUserId(user?.id ?? null);
      if (!user) {
        setAllNotifications([]);
        setError(null);
        setLoading(false);
        silencePushWithoutSession().catch(error =>
          logError('Error al apagar los push de la sesión anterior', error)
        );
      }
    });
    return () => unsubscribe();
  }, []);

  // Push: registra el token del dispositivo al iniciar sesión (el borrado ocurre en logout(); si no se pudo, al quedar sin sesión se apagan).
  useEffect(() => {
    if (!userId) return;
    registerForPushNotifications(userId).catch(error =>
      logError('Error al registrar notificaciones push', error)
    );
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    configureForegroundHandler();
  }, [userId]);

  // Carga inicial + Realtime; el canal se cierra en el cleanup
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    fetchNotifications();
    const unsubscribe = subscribeToNotifications(userId, () => {
      fetchNotifications();
    });
    return () => unsubscribe();
  }, [userId, fetchNotifications]);

  return (
    <NotificationContext.Provider value={{
      notifications,
      messageNotifications,
      hasUnread,
      loading,
      error,
      reload,
      fetchNotifications,
      markAllAsRead,
      markAsRead
    }}>
      {children}
      <PushNavigation userId={userId} onReceived={fetchNotifications} />
    </NotificationContext.Provider>
  );
};
