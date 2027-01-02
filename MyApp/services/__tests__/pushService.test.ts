import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockUpsert = jest.fn<(...a: any[]) => Promise<any>>();
const mockDeleteEq = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetPerms = jest.fn<(...a: any[]) => Promise<any>>();
const mockRequestPerms = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetToken = jest.fn<(...a: any[]) => Promise<any>>();
const mockConstants: { expoConfig: any } = { expoConfig: { extra: { eas: { projectId: 'proj-123' } } } };
const mockDevice = { isDevice: true };

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => void mockStorage.set(key, value),
    removeItem: async (key: string) => void mockStorage.delete(key),
  },
}));
const mockGetSession: any = jest.fn();
const mockAutoRegistration: any = jest.fn();
const mockUnregisterDevice: any = jest.fn();
jest.mock('../supabase/client', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession() },
    from: () => ({
      upsert: (...a: any[]) => mockUpsert(...a),
      delete: () => ({ eq: (...a: any[]) => mockDeleteEq(...a) }),
    }),
  },
}));
const mockLastResponse: any = jest.fn(async () => null);
const mockClearLast: any = jest.fn();
let mockTap: any;
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...a: any[]) => mockGetPerms(...a),
  requestPermissionsAsync: (...a: any[]) => mockRequestPerms(...a),
  getExpoPushTokenAsync: (...a: any[]) => mockGetToken(...a),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  setNotificationHandler: jest.fn(),
  setAutoServerRegistrationEnabledAsync: (...a: any[]) => mockAutoRegistration(...a),
  unregisterForNotificationsAsync: () => mockUnregisterDevice(),
  AndroidImportance: { DEFAULT: 3 },
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: (listener: any) => {
    mockTap = listener;
    return { remove: jest.fn() };
  },
  getLastNotificationResponseAsync: (...a: any[]) => mockLastResponse(...a),
  clearLastNotificationResponse: () => mockClearLast(),
}));
jest.mock('expo-device', () => ({
  get isDevice() {
    return mockDevice.isDevice;
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockConstants.expoConfig;
    },
  },
}));

import {
  getExpoPushToken,
  getInitialPushRoute,
  subscribeToPushEvents,
  registerForPushNotifications,
  unregisterPushToken,
  silencePushWithoutSession,
  getRouteForPushData,
} from '../pushService';

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockDevice.isDevice = true;
  mockConstants.expoConfig = { extra: { eas: { projectId: 'proj-123' } } };
  mockGetPerms.mockResolvedValue({ status: 'granted' });
  mockGetToken.mockResolvedValue({ data: 'ExponentPushToken[abc]' });
  mockUpsert.mockResolvedValue({ error: null });
  mockDeleteEq.mockResolvedValue({ error: null });
});

describe('getExpoPushToken', () => {
  it('devuelve el token usando el projectId de la configuración', async () => {
    expect(await getExpoPushToken()).toBe('ExponentPushToken[abc]');
    expect(mockGetToken).toHaveBeenCalledWith({ projectId: 'proj-123' });
    expect(mockRequestPerms).not.toHaveBeenCalled();
  });

  it('pide permiso si aún no está concedido', async () => {
    mockGetPerms.mockResolvedValue({ status: 'undetermined' });
    mockRequestPerms.mockResolvedValue({ status: 'granted' });
    expect(await getExpoPushToken()).toBe('ExponentPushToken[abc]');
    expect(mockRequestPerms).toHaveBeenCalled();
  });

  it('devuelve null si el usuario niega el permiso', async () => {
    mockGetPerms.mockResolvedValue({ status: 'undetermined' });
    mockRequestPerms.mockResolvedValue({ status: 'denied' });
    expect(await getExpoPushToken()).toBeNull();
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it('devuelve null sin fallar si falta el projectId', async () => {
    mockConstants.expoConfig = { extra: {} };
    expect(await getExpoPushToken()).toBeNull();
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it('devuelve null en un simulador', async () => {
    mockDevice.isDevice = false;
    expect(await getExpoPushToken()).toBeNull();
  });

  it('devuelve null si getExpoPushTokenAsync lanza', async () => {
    mockGetToken.mockRejectedValue(new Error('boom'));
    expect(await getExpoPushToken()).toBeNull();
  });
});

describe('registerForPushNotifications', () => {
  it('hace upsert del token por token', async () => {
    const token = await registerForPushNotifications('user-1');
    expect(token).toBe('ExponentPushToken[abc]');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'ExponentPushToken[abc]', user_id: 'user-1', platform: expect.any(String) }),
      { onConflict: 'token' }
    );
  });

  it('devuelve null si Supabase responde con error', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'rls' } });
    expect(await registerForPushNotifications('user-1')).toBeNull();
  });

  it('no consulta nada sin token', async () => {
    mockGetPerms.mockResolvedValue({ status: 'denied' });
    mockRequestPerms.mockResolvedValue({ status: 'denied' });
    expect(await registerForPushNotifications('user-1')).toBeNull();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});

describe('unregisterPushToken', () => {
  it('borra el token registrado en este dispositivo', async () => {
    await registerForPushNotifications('user-1');
    await unregisterPushToken();
    expect(mockDeleteEq).toHaveBeenCalledWith('token', 'ExponentPushToken[abc]');
    mockDeleteEq.mockClear();
    await unregisterPushToken(); // ya borrado: no hace nada
    expect(mockDeleteEq).not.toHaveBeenCalled();
  });

  it('borra el de la vez anterior si al abrir la app no se pudo registrar otra vez', async () => {
    await registerForPushNotifications('user-1');
    await jest.isolateModulesAsync(async () => {
      const reopened = require('../pushService') as typeof import('../pushService');
      mockGetToken.mockRejectedValue(new Error('sin red'));
      expect(await reopened.registerForPushNotifications('user-1')).toBeNull();
      await reopened.unregisterPushToken();
    });
    expect(mockDeleteEq).toHaveBeenCalledWith('token', 'ExponentPushToken[abc]');
    expect(mockStorage.size).toBe(0);
  });

  it('si no se pudo borrar del servidor, lo conserva para el siguiente intento', async () => {
    await registerForPushNotifications('user-1');
    mockDeleteEq.mockResolvedValueOnce({ error: { message: 'sin red' } });
    await unregisterPushToken();
    await jest.isolateModulesAsync(async () => {
      await (require('../pushService') as typeof import('../pushService')).unregisterPushToken();
    });
    expect(mockDeleteEq).toHaveBeenCalledTimes(2);
  });
});

describe('silencePushWithoutSession', () => {
  const calls: string[] = [];
  beforeEach(async () => {
    calls.length = 0;
    mockStorage.clear();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockAutoRegistration.mockImplementation(async (on: boolean) => void calls.push(`auto:${on}`));
    mockUnregisterDevice.mockImplementation(async () => void calls.push('apagar'));
    await registerForPushNotifications('user-1');
  });

  it('si al salir no se pudo borrar el token, apaga los push del teléfono una sola vez', async () => {
    mockDeleteEq.mockResolvedValueOnce({ error: { message: 'sin red' } });
    await unregisterPushToken();
    await silencePushWithoutSession();
    await silencePushWithoutSession();
    expect(calls).toEqual(['auto:false', 'apagar']);
    expect(mockStorage.size).toBe(0);
  });

  it('no hace nada si el token sí se borró al salir', async () => {
    await unregisterPushToken();
    await silencePushWithoutSession();
    expect(calls).toEqual([]);
  });

  it.each([
    ['todavía hay sesión', { data: { session: { user: { id: 'user-1' } } }, error: null }],
    ['la sesión vencida sigue guardada y no hay red', { data: { session: null }, error: { message: 'sin red' } }],
  ])('no los apaga si %s', async (_name, session) => {
    mockGetSession.mockResolvedValue(session);
    await silencePushWithoutSession();
    expect(calls).toEqual([]);
    expect(mockStorage.size).toBe(1);
  });

  it('si no se pudo, lo intenta otra vez al abrir la app', async () => {
    mockUnregisterDevice.mockRejectedValueOnce(new Error('sin red'));
    await silencePushWithoutSession();
    expect(mockStorage.size).toBe(1);
    await jest.isolateModulesAsync(async () => {
      await (require('../pushService') as typeof import('../pushService')).silencePushWithoutSession();
    });
    expect(calls).toEqual(['auto:false', 'auto:false', 'apagar']);
    expect(mockStorage.size).toBe(0);
  });

  it('quien entra mientras se apagan se registra después, y conserva su token', async () => {
    let finish!: () => void;
    mockUnregisterDevice.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = () => resolve())));
    mockGetToken.mockClear();
    const silenced = silencePushWithoutSession();
    const registered = registerForPushNotifications('user-2');
    await new Promise<void>((resolve) => setImmediate(() => resolve()));
    expect(mockGetToken).not.toHaveBeenCalled();
    finish();
    await Promise.all([silenced, registered]);
    expect(mockUpsert).toHaveBeenLastCalledWith(expect.objectContaining({ user_id: 'user-2' }), { onConflict: 'token' });
    expect(mockStorage.size).toBe(1);
  });
});

describe('getRouteForPushData', () => {
  it('chat_message abre el chat con el remitente', () => {
    expect(getRouteForPushData({ type: 'chat_message', from_user_id: 'u2', content_id: 's1' })).toEqual({
      pathname: '/extra/chat',
      params: { friendId: 'u2' },
    });
  });
  it('forum_answer_like abre la pregunta relacionada', () => {
    expect(
      getRouteForPushData({ type: 'forum_answer_like', content_id: 'a1', related_content_id: 'q1' })
    ).toEqual({ pathname: '/extra/questionDetail', params: { questionId: 'q1', scrollToAnswerId: 'a1' } });
  });
  it.each(['raite_seat_requested', 'raite_seat_accepted', 'raite_seat_rejected', 'raite_seat_cancelled', 'raite_trip_cancelled'])(
    '%s abre el detalle del raite',
    (type) => {
      expect(getRouteForPushData({ type, content_id: 't1' })).toEqual({
        pathname: '/extra/raiteDetail',
        params: { raiteId: 't1' },
      });
    }
  );
  it.each(['plan_created', 'plan_joined', 'plan_updated', 'plan_cancelled', 'plan_reminder'])(
    '%s abre el plan',
    (type) => {
      expect(getRouteForPushData({ type, content_id: 'p1' })).toEqual({
        pathname: '/extra/planDetail',
        params: { planId: 'p1' },
      });
    }
  );
  it('plan_message abre el chat del plan', () => {
    expect(getRouteForPushData({ type: 'plan_message', content_id: 'p1' })).toEqual({
      pathname: '/extra/planChat',
      params: { planId: 'p1' },
    });
  });
  it('raite_request sigue abriendo el mapa', () => {
    expect(getRouteForPushData({ type: 'raite_request', content_id: 'x', from_user_id: 'u2' })?.pathname).toBe(
      '/(drawer)/(tabs)/map'
    );
  });
  it('report_created lleva a la cola de moderación de admin', () => {
    expect(getRouteForPushData({ type: 'report_created', content_id: 'r1', from_user_id: 'u9' })).toEqual({
      pathname: '/(drawer)/(adminTabs)/reports',
    });
  });
  it('university_request lleva a las solicitudes del panel', () => {
    expect(getRouteForPushData({ type: 'university_request', content_id: 's1', from_user_id: 'u9' })).toEqual({
      pathname: '/(drawer)/(adminTabs)/universities',
    });
  });
  it('las amistades abren el perfil y un raite aceptado, el chat', () => {
    const profile = { pathname: '/extra/friendProfile', params: { uid: 'u2' } };
    expect(getRouteForPushData({ type: 'friend_request', from_user_id: 'u2' })).toEqual(profile);
    expect(getRouteForPushData({ type: 'friend_accepted', from_user_id: 'u2' })).toEqual(profile);
    expect(getRouteForPushData({ type: 'raite_accepted', from_user_id: 'u2' })).toEqual({
      pathname: '/extra/chat',
      params: { friendId: 'u2' },
    });
  });

  it('sin remitente va a notificaciones y sin tipo no navega', () => {
    expect(getRouteForPushData({ type: 'friend_request' })).toEqual({ pathname: '/extra/notifications' });
    expect(getRouteForPushData({})).toBeNull();
    expect(getRouteForPushData(null)).toBeNull();
  });
});

describe('notificación tocada', () => {
  const response = (identifier: string) => ({
    notification: { request: { identifier, content: { data: { type: 'raite_request', contentId: 'r1' } } } },
  });

  it('se atiende una sola vez aunque llegue por el listener y como la última guardada', async () => {
    const onOpened = jest.fn();
    subscribeToPushEvents({ onOpened });
    mockLastResponse.mockResolvedValue(response('a'));

    expect(await getInitialPushRoute()).not.toBeNull();
    mockTap(response('a'));
    expect(onOpened).not.toHaveBeenCalled();
    expect(await getInitialPushRoute()).toBeNull();
    expect(mockClearLast).toHaveBeenCalled();

    mockTap(response('b'));
    expect(onOpened).toHaveBeenCalledTimes(1);
  });
});
