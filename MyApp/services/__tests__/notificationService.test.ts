import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockUpdate = jest.fn();
const mockEqCalls: any[][] = [];
const mockOn = jest.fn();
const mockSubscribe = jest.fn();
const mockChannel = jest.fn();
const mockRemoveChannel = jest.fn();
let mockSelectResult: { data: any; error: any } = { data: [], error: null };
let mockUpdateResult: { error: any } = { error: null };

jest.mock('../supabase/client', () => {
  const updateChain: any = {
    eq: (...a: any[]) => {
      mockEqCalls.push(a);
      return updateChain;
    },
    then: (res: any, rej: any) => Promise.resolve(mockUpdateResult).then(res, rej),
  };
  // Aplica los filtros y el tope como la base: el tope va al final, sin importar el orden de las llamadas.
  const selectChain = () => {
    const filters: ((row: any) => boolean)[] = [];
    let max = Infinity;
    const chain: any = {
      eq: (column: string, value: any) => {
        filters.push((row) => row[column] === value);
        return chain;
      },
      neq: (column: string, value: any) => {
        filters.push((row) => row[column] !== value);
        return chain;
      },
      order: () => chain,
      limit: (count: number) => {
        max = count;
        return chain;
      },
      then: (res: any, rej: any) => {
        const { data, error } = mockSelectResult;
        const rows = data
          ?.filter((row: any) => filters.every((matches) => matches(row)))
          .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))
          .slice(0, max);
        return Promise.resolve({ data: rows ?? null, error }).then(res, rej);
      },
    };
    return chain;
  };
  return {
    supabase: {
      from: () => ({
        select: () => selectChain(),
        update: (...a: any[]) => {
          mockUpdate(...a);
          return updateChain;
        },
      }),
      channel: (...a: any[]) => {
        mockChannel(...a);
        const ch: any = {
          on: (...b: any[]) => {
            mockOn(...b);
            return ch;
          },
          subscribe: (...b: any[]) => {
            mockSubscribe(...b);
            return ch;
          },
        };
        return ch;
      },
      removeChannel: (...a: any[]) => mockRemoveChannel(...a),
    },
  };
});

const mockBlockedIds = jest.fn<(userId: string) => Promise<string[]>>();
jest.mock('../moderationService', () => ({
  ...(jest.requireActual('../moderationService') as object),
  getBlockedIds: (userId: string) => mockBlockedIds(userId),
}));

import {
  getNotifications,
  subscribeToNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  markChatNotificationsRead,
} from '../notificationService';

beforeEach(() => {
  jest.clearAllMocks();
  mockEqCalls.length = 0;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockBlockedIds.mockResolvedValue([]);
  mockSelectResult = { data: [], error: null };
  mockUpdateResult = { error: null };
});

describe('notificationService', () => {
  it('getNotifications mapea filas a Notification', async () => {
    mockSelectResult = {
      data: [
        {
          id: 'n1',
          user_id: 'u2',
          from_user_id: 'u1',
          type: 'post_like',
          content_id: 'p1',
          content_text: '',
          related_content_id: null,
          read: false,
          created_at: '2026-10-24T00:00:00Z',
          sender: { name: 'Ana', photo_url: 'http://img/a.jpg' },
        },
      ],
      error: null,
    };
    const [n] = await getNotifications('u2');
    expect(n).toMatchObject({
      id: 'n1',
      type: 'post_like',
      fromUserId: 'u1',
      fromUserName: 'Ana',
      fromUserPhoto: 'http://img/a.jpg',
      toUserId: 'u2',
      contentId: 'p1',
      read: false,
      timestamp: new Date('2026-10-24T00:00:00Z').getTime(),
    });
  });

  it('getNotifications quita los avisos de personas bloqueadas, menos los reportes', async () => {
    const row = (id: string, type: string, from: string) => ({
      id, type, user_id: 'yo', from_user_id: from, content_id: 'c', content_text: '', related_content_id: null,
      read: false, created_at: '2026-10-24T00:00:00Z', sender: null,
    });
    mockBlockedIds.mockResolvedValue(['bloqueada']);
    mockSelectResult = {
      data: [
        row('1', 'chat_message', 'bloqueada'),
        row('2', 'report_created', 'bloqueada'),
        row('3', 'friend_request', 'ana'),
      ],
      error: null,
    };
    expect((await getNotifications('yo')).map((n) => n.id)).toEqual(['2', '3']);
    expect(mockBlockedIds).toHaveBeenCalledWith('yo');
  });

  it('getNotifications: una plática larga no deja fuera a los demás avisos', async () => {
    const row = (id: string, type: string, minute: number, read = false) => ({
      id, type, user_id: 'yo', from_user_id: 'ana', content_id: 'c', content_text: '', related_content_id: null,
      read, created_at: new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString(), sender: null,
    });
    mockSelectResult = {
      data: [
        row('amistad', 'friend_request', 0),
        ...Array.from({ length: 250 }, (_, i) => row(`leido-${i}`, 'chat_message', i + 1, true)),
        row('sin-leer', 'chat_message', 300),
        row('postal', 'post_comment', 301),
      ],
      error: null,
    };
    expect((await getNotifications('yo')).map((n) => n.id)).toEqual(['postal', 'sin-leer', 'amistad']);
  });

  it('getNotifications propaga errores', async () => {
    mockSelectResult = { data: null, error: { message: 'x' } };
    await expect(getNotifications('u2')).rejects.toEqual({ message: 'x' });
  });

  it('subscribeToNotifications filtra por usuario y cierra el canal al limpiar', () => {
    const onChange = jest.fn();
    const cleanup = subscribeToNotifications('u2', onChange);
    expect(mockChannel).toHaveBeenCalledWith('notifications:u2');
    expect(mockOn).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ table: 'notifications', filter: 'user_id=eq.u2' }),
      expect.any(Function)
    );
    expect(mockSubscribe).toHaveBeenCalled();
    (mockOn.mock.calls[0][2] as () => void)();
    expect(onChange).toHaveBeenCalled();
    expect(mockRemoveChannel).not.toHaveBeenCalled();
    cleanup();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
  });

  it('subscribeToNotifications recarga en cada SUBSCRIBED y nada tras la limpieza', () => {
    const onChange = jest.fn();
    const cleanup = subscribeToNotifications('u2', onChange);
    const emit = mockSubscribe.mock.calls[0][0] as (status: string) => void;
    const event = mockOn.mock.calls[0][2] as () => void;

    emit('SUBSCRIBED');
    emit('SUBSCRIBED');
    expect(onChange).toHaveBeenCalledTimes(2);
    emit('CHANNEL_ERROR');
    emit('TIMED_OUT');
    emit('CLOSED');
    expect(onChange).toHaveBeenCalledTimes(2);

    cleanup();
    emit('SUBSCRIBED');
    event();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('markNotificationRead y markAllNotificationsRead actualizan read', async () => {
    await markNotificationRead('n1');
    expect(mockUpdate).toHaveBeenCalledWith({ read: true });
    expect(mockEqCalls).toContainEqual(['id', 'n1']);

    mockEqCalls.length = 0;
    await markAllNotificationsRead('u2');
    expect(mockEqCalls).toEqual([
      ['user_id', 'u2'],
      ['read', false],
    ]);
  });

  it('markChatNotificationsRead limita a la sesión', async () => {
    await markChatNotificationsRead('u2', 's1');
    expect(mockEqCalls).toContainEqual(['type', 'chat_message']);
    expect(mockEqCalls).toContainEqual(['content_id', 's1']);
  });

  it('markNotificationRead lanza si falla', async () => {
    mockUpdateResult = { error: { message: 'x' } };
    await expect(markNotificationRead('n1')).rejects.toEqual({ message: 'x' });
  });
});
