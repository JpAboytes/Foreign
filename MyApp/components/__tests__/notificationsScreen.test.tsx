import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
const mockPush = jest.fn();
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, dismissTo: jest.fn() }),
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
  },
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

const mockMarkAsRead = jest.fn<(id: string) => Promise<void>>();
const mockMarkAll = jest.fn<() => Promise<boolean>>();
const mockFetch = jest.fn<() => Promise<void>>();
const mockItem = (id: string, type: string) => ({
  id, type, fromUserId: 'ana', fromUserName: 'Ana', contentId: 'ana', contentText: '', read: false, timestamp: 1,
});
jest.mock('../../context/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [mockItem('n1', 'friend_request'), mockItem('n2', 'friend_accepted'), mockItem('n3', 'raite_accepted')],
    messageNotifications: [],
    hasUnread: true,
    loading: false,
    error: null,
    fetchNotifications: mockFetch,
    markAsRead: mockMarkAsRead,
    markAllAsRead: mockMarkAll,
  }),
}));

import NotificationsScreen from '../../app/extra/notifications';
import * as Haptics from 'expo-haptics';
import { Alert } from '../../utils/alerts';
import NotificationRow from '../notifications/NotificationRow';

describe('Notificaciones', () => {
  let tree: TestRenderer.ReactTestRenderer;
  beforeEach(async () => {
    jest.clearAllMocks();
    mockMarkAsRead.mockResolvedValue(undefined);
    mockFetch.mockResolvedValue(undefined);
    await act(async () => {
      tree = TestRenderer.create(<NotificationsScreen />);
    });
  });

  it.each([
    ['n1', 'te ha enviado una solicitud de amistad', { pathname: '/extra/friendProfile', params: { uid: 'ana' } }],
    ['n2', 'ha aceptado tu solicitud de amistad', { pathname: '/extra/friendProfile', params: { uid: 'ana' } }],
    ['n3', 'ha aceptado tu solicitud de raite', { pathname: '/extra/chat', params: { friendId: 'ana' } }],
  ])('%s dice «%s» y al tocarlo abre su pantalla', async (id, text, route) => {
    const row = tree.root.findAllByType(NotificationRow).find(({ props }) => props.item.id === id)!;
    expect(row.findAll(({ props }) => [props.children].flat().includes(text)).length).toBeGreaterThan(0);
    await act(async () => row.props.onPress());
    expect(mockMarkAsRead).toHaveBeenCalledWith(id);
    expect(mockPush).toHaveBeenCalledWith(route);
  });

  it('abre el aviso sin esperar a que se guarde como leído', () => {
    mockMarkAsRead.mockReturnValue(new Promise(() => {}));
    const row = tree.root.findAllByType(NotificationRow).find(({ props }) => props.item.id === 'n1')!;
    act(() => row.props.onPress());
    expect(mockMarkAsRead).toHaveBeenCalledWith('n1');
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('al regresar a la pantalla vuelve a leer los avisos', () => {
    mockFetch.mockClear();
    act(() => mockFocus());
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('si no se pudo marcar todo como leído lo dice, en vez de vibrar como si hubiera salido bien', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const press = () =>
      act(async () => tree.root.findAllByProps({ title: 'Marcar todo como leído' })[0].props.onPress());
    mockMarkAll.mockResolvedValueOnce(false);
    await press();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    mockMarkAll.mockResolvedValueOnce(true);
    await press();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });
});
