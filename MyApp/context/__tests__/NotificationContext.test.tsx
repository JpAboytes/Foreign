import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockGet: any = jest.fn();
const mockMarkRead: any = jest.fn();
const mockMarkAll: any = jest.fn();
const mockSilence: any = jest.fn(async () => undefined);
let authCb: any;

jest.mock('../../components/PushNavigation', () => () => null);
jest.mock('../../services/auth', () => ({
  subscribeToAuthChanges: (cb: any) => {
    authCb = cb;
    return () => {};
  },
}));
jest.mock('../../services/pushService', () => ({
  configureForegroundHandler: jest.fn(),
  registerForPushNotifications: () => Promise.resolve(),
  silencePushWithoutSession: () => mockSilence(),
}));
jest.mock('../../services/notificationService', () => ({
  getNotifications: (...a: any[]) => mockGet(...a),
  markAllNotificationsRead: (id: string) => mockMarkAll(id),
  markNotificationRead: (id: string) => mockMarkRead(id),
  subscribeToNotifications: () => () => {},
}));

import { NotificationProvider, useNotifications } from '../NotificationContext';

async function mount() {
  const ref: { current: ReturnType<typeof useNotifications> | null } = { current: null };
  function Harness() {
    ref.current = useNotifications();
    return null;
  }
  await act(async () => {
    TestRenderer.create(
      <NotificationProvider>
        <Harness />
      </NotificationProvider>
    );
  });
  await act(async () => {
    authCb({ id: 'u1' });
  });
  return ref;
}

describe('NotificationContext: error y reintento', () => {
  beforeEach(() => {
    mockGet.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('expone el error y reload lo limpia al recuperarse', async () => {
    mockGet.mockRejectedValueOnce(new Error('boom'));
    const ref = await mount();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar tus notificaciones.');

    mockGet.mockResolvedValue([
      { id: 'n1', type: 'post_like', contentId: 'p1', fromUserId: 'x', fromUserName: 'Ana', read: false, timestamp: 1 },
    ]);
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.notifications).toHaveLength(1);
  });

  it('al quedar sin sesión apaga los push que no se pudieron borrar', async () => {
    mockGet.mockResolvedValue([]);
    await mount();
    expect(mockSilence).not.toHaveBeenCalled();
    await act(async () => authCb(null));
    expect(mockSilence).toHaveBeenCalledTimes(1);
  });

  it('los raites que aceptaron personas distintas van separados y se leen por separado', async () => {
    const accepted = (id: string, from: string) => ({
      id, type: 'raite_accepted', contentId: 'u1', fromUserId: from, fromUserName: from, read: false, timestamp: 1,
    });
    mockGet.mockResolvedValue([accepted('n1', 'Ana'), accepted('n2', 'Beto')]);
    const ref = await mount();
    expect(ref.current!.notifications.map((n) => n.fromUserId)).toEqual(['Ana', 'Beto']);
    await act(async () => ref.current!.markAsRead('n1'));
    expect(mockMarkRead.mock.calls).toEqual([['n1']]);
  });

  // Cada aviso que cambia en la base pide la lista otra vez: con varias en vuelo pueden llegar en otro orden.
  describe('con varias cargas en vuelo', () => {
    const like = (read: boolean) => ({
      id: 'n1', type: 'post_like', contentId: 'p1', fromUserId: 'x', fromUserName: 'Ana', read, timestamp: 1,
    });
    const deferred = () => {
      let resolve: any;
      let reject: any;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    };

    it('una respuesta vieja no pisa a la nueva', async () => {
      mockGet.mockResolvedValueOnce([like(false)]);
      const ref = await mount();
      const [older, newer] = [deferred(), deferred()];
      mockGet.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
      await act(async () => {
        void ref.current!.fetchNotifications();
        void ref.current!.fetchNotifications();
      });
      await act(async () => newer.resolve([like(true)]));
      expect(ref.current!.hasUnread).toBe(false);
      await act(async () => older.resolve([like(false)]));
      expect(ref.current!.hasUnread).toBe(false);
    });

    it('el fallo de una carga vieja no deja error si la nueva llegó bien', async () => {
      mockGet.mockResolvedValueOnce([]);
      const ref = await mount();
      const [older, newer] = [deferred(), deferred()];
      mockGet.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
      await act(async () => {
        void ref.current!.fetchNotifications();
        void ref.current!.fetchNotifications();
      });
      await act(async () => newer.resolve([]));
      await act(async () => older.reject(new Error('red')));
      expect(ref.current!.error).toBeNull();
    });
  });

  it('markAllAsRead dice si se guardó, y si falla los avisos siguen sin leer', async () => {
    mockGet.mockResolvedValue([
      { id: 'n1', type: 'post_like', contentId: 'p1', fromUserId: 'x', fromUserName: 'Ana', read: false, timestamp: 1 },
    ]);
    const ref = await mount();
    let saved: unknown;
    mockMarkAll.mockRejectedValueOnce(new Error('red'));
    await act(async () => { saved = await ref.current!.markAllAsRead(); });
    expect(saved).toBe(false);
    expect(ref.current!.hasUnread).toBe(true);

    mockMarkAll.mockResolvedValueOnce(undefined);
    await act(async () => { saved = await ref.current!.markAllAsRead(); });
    expect(saved).toBe(true);
    expect(ref.current!.hasUnread).toBe(false);
  });
});
