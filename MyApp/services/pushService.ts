import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase/client';

import { logError, logWarning } from './monitoring';
import {
  isPlanNotification,
  isRaiteTripNotification,
  personNotificationRoute,
  planNotificationPath,
  universityNotificationPath,
} from '../utils/notificationText';
// Datos que envía la cola de push (ver trigger enqueue_push_for_notification).
export interface PushData {
  notification_id?: string;
  type?: string;
  from_user_id?: string;
  content_id?: string;
  related_content_id?: string;
}

// Destino de navegación para expo-router.
export interface PushRoute {
  pathname: string;
  params?: Record<string, string>;
}

// También se guarda en el teléfono: si al abrir la app no se pudo registrar otra vez (p. ej. sin red), al cerrar
// sesión hay que borrar el de la vez anterior, o seguirían llegando los push de esa cuenta.
const TOKEN_KEY = 'pushToken';
let registeredToken: string | null = null;

const rememberToken = async (token: string | null): Promise<void> => {
  registeredToken = token;
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    logError('Error al guardar el push token en el teléfono', error);
  }
};

const readStoredToken = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch (error) {
    logError('Error al leer el push token del teléfono', error);
    return null;
  }
};

// Cómo se muestran las notificaciones con la app en primer plano.
export const configureForegroundHandler = (): void => {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
};

const getProjectId = (): string | undefined => {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId;
};

// Pide permiso (si hace falta) y devuelve el Expo push token, o null si no es posible.
export const getExpoPushToken = async (): Promise<string | null> => {
  try {
    if (!Device.isDevice) {
      logWarning('Las notificaciones push requieren un dispositivo físico.');
      return null;
    }

    const projectId = getProjectId();
    if (!projectId) {
      logWarning('Falta extra.eas.projectId en la configuración; no se registra el push token.');
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'General',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') {
      logWarning('El usuario no concedió permiso de notificaciones.');
      return null;
    }

    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data ?? null;
  } catch (error) {
    logError('Error al obtener el push token', error);
    return null;
  }
};

// Registrar y apagar van uno tras otro: si se cruzan, apagar lo de la sesión anterior dejaría sin push a quien acaba de entrar.
let lastChange: Promise<unknown> = Promise.resolve();
const inOrder = <T>(change: () => Promise<T>): Promise<T> => {
  const result = lastChange.then(change);
  lastChange = result.catch(() => undefined);
  return result;
};

// Obtiene el token y lo guarda (upsert) en push_tokens para el usuario. Devuelve el token o null.
export const registerForPushNotifications = (userId: string): Promise<string | null> =>
  inOrder(() => registerToken(userId));

const registerToken = async (userId: string): Promise<string | null> => {
  if (!userId) return null;
  const token = await getExpoPushToken();
  if (!token) return null;

  // Antes de mandarlo: aunque se pierda la respuesta, el servidor pudo haberlo guardado.
  await rememberToken(token);
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const { error } = await supabase
    .from('push_tokens')
    .upsert(
      { token, user_id: userId, platform, updated_at: new Date().toISOString() },
      { onConflict: 'token' }
    );
  if (error) {
    logError('Error al guardar el push token', error);
    return null;
  }
  return token;
};

// Borra el token de este dispositivo. Debe llamarse antes de cerrar sesión (RLS: solo el dueño borra).
export const unregisterPushToken = async (): Promise<void> => {
  const token = registeredToken ?? (await readStoredToken());
  if (!token) return;
  const { error } = await supabase.from('push_tokens').delete().eq('token', token);
  if (error) {
    logError('Error al eliminar el push token', error);
    return;
  }
  await rememberToken(null);
};

// La sesión terminó sin poder borrar el token del servidor (sin red, o se cerró desde otro teléfono). Ya sin sesión RLS no deja
// borrarlo, así que se apagan los push en este teléfono; Expo lo reporta como no registrado y `send-push` borra la fila.
// Si falla (en Android necesita red) el token se conserva y se intenta otra vez al abrir la app. Al entrar se registra de nuevo.
export const silencePushWithoutSession = (): Promise<void> =>
  inOrder(async () => {
    const token = registeredToken ?? (await readStoredToken());
    if (!token) return;
    // Con la sesión vencida y sin red también llega «sin usuario», pero la cuenta sigue en el teléfono.
    const { data, error } = await supabase.auth.getSession();
    if (data.session || error) return;
    try {
      // Primero esto: si no, expo-notifications vuelve a registrar el teléfono en el siguiente arranque.
      await Notifications.setAutoServerRegistrationEnabledAsync(false);
      await Notifications.unregisterForNotificationsAsync();
    } catch {
      logWarning('No se pudieron apagar los push de la sesión anterior; se intentará al abrir la app.');
      return;
    }
    await rememberToken(null);
  });

// Traduce los datos de una notificación a una ruta de la app (misma lógica que la pantalla de notificaciones).
export const getRouteForPushData = (data: PushData | null | undefined): PushRoute | null => {
  const type = data?.type;
  if (!type) return null;
  const contentId = data?.content_id ?? '';

  if (type === 'chat_message') {
    // La pantalla de chat se abre por el id del otro usuario (el remitente).
    return data?.from_user_id
      ? { pathname: '/extra/chat', params: { friendId: data.from_user_id } }
      : null;
  }
  if (type.startsWith('post_')) {
    return contentId
      ? { pathname: '/extra/post', params: { id: contentId } }
      : null;
  }
  if (type.startsWith('forum_question_')) {
    return contentId ? { pathname: '/extra/questionDetail', params: { questionId: contentId } } : null;
  }
  if (type.startsWith('forum_answer_')) {
    return data?.related_content_id
      ? {
          pathname: '/extra/questionDetail',
          params: { questionId: data.related_content_id, scrollToAnswerId: contentId },
        }
      : null;
  }
  if (isRaiteTripNotification(type)) {
    return contentId ? { pathname: '/extra/raiteDetail', params: { raiteId: contentId } } : null;
  }
  if (isPlanNotification(type)) {
    return contentId ? { pathname: planNotificationPath(type), params: { planId: contentId } } : null;
  }
  const personRoute = personNotificationRoute(type, data?.from_user_id);
  if (personRoute) return personRoute;
  const universityPath = universityNotificationPath(type);
  if (universityPath) return { pathname: universityPath };
  if (type === 'raite_request') {
    return {
      pathname: '/(drawer)/(tabs)/map',
      params: { showRaiteRequest: contentId, fromUserId: data?.from_user_id ?? '', openedAt: String(Date.now()) },
    };
  }
  if (type === 'report_created') {
    // Aviso a administradores (Apple 1.2): lleva a la cola de moderación.
    return { pathname: '/(drawer)/(adminTabs)/reports' };
  }
  if (type === 'university_request') return { pathname: '/(drawer)/(adminTabs)/universities' };
  // Lo demás: bandeja de notificaciones.
  return { pathname: '/extra/notifications' };
};

let lastOpenedId: string | null = null;

// El mismo toque puede llegar dos veces: por el listener y como la última respuesta guardada. Se atiende una vez
// y se borra; si no, volvía a abrirse al cerrar sesión y entrar de nuevo.
const takeRoute = (response: Notifications.NotificationResponse): PushRoute | null => {
  const { identifier, content } = response.notification.request;
  Notifications.clearLastNotificationResponse();
  if (identifier === lastOpenedId) return null;
  lastOpenedId = identifier;
  return getRouteForPushData((content.data ?? {}) as PushData);
};

// Escucha notificaciones recibidas (primer plano) y tocadas. Devuelve la función de limpieza.
export const subscribeToPushEvents = (handlers: {
  onReceived?: (data: PushData) => void;
  onOpened: (route: PushRoute) => void;
}): (() => void) => {
  const received = Notifications.addNotificationReceivedListener(n => {
    handlers.onReceived?.((n.request.content.data ?? {}) as PushData);
  });
  const response = Notifications.addNotificationResponseReceivedListener(r => {
    const route = takeRoute(r);
    if (route) handlers.onOpened(route);
  });
  return () => {
    received.remove();
    response.remove();
  };
};

// Notificación que abrió la app desde cerrada (arranque en frío).
export const getInitialPushRoute = async (): Promise<PushRoute | null> => {
  const response = await Notifications.getLastNotificationResponseAsync();
  return response ? takeRoute(response) : null;
};
