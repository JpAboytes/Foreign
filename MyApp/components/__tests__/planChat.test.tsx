import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../utils/features', () => ({ plansEnabled: () => true }));
const mockPush = jest.fn();
let mockFocus = 0;
const mockRouter = { push: mockPush, back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ planId: mockPlanId }),
  // `mockFocus` sube cuando la pantalla vuelve a quedar a la vista.
  useFocusEffect: (effect: () => any) => require('react').useEffect(effect, [effect, mockFocus]),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => [{ user: { id: 'yo' }, isLoading: false }] }));
const mockBlocked: string[] = [];
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: mockBlocked }) }));
const mockReport = jest.fn();
const mockBlock = jest.fn();
jest.mock('../../hooks/useModeration', () => ({
  useModeration: () => ({ openReportMenu: mockReport, confirmBlock: mockBlock }),
}));
let mockConversations: any[] = [];
let mockError: string | null = null;
jest.mock('../../hooks/useDirectConversations', () => ({
  useDirectConversations: () => ({ conversations: mockConversations, loading: false, error: mockError, reload: jest.fn() }),
}));

let mockChat: any;
let mockChats: any[] = [];
const mockSend = jest.fn<(...a: any[]) => Promise<void>>();
const mockRead = jest.fn<(...a: any[]) => Promise<void>>();
let mockIds = 0;
let mockPlanId = 'p1';
const mockSubscribe = jest.fn();
jest.mock('../../services/planChatService', () => ({
  MAX_MESSAGE: 2000,
  MESSAGES_PAGE: 3,
  subscribeToPlanChat: (_plan: string, _user: string, limit: number, onChat: (chat: any) => void, onError: () => void) => {
    mockSubscribe(limit);
    if (mockChat) onChat(mockChat);
    else onError();
    return () => {};
  },
  subscribeToPlanChats: (onChats: (chats: any[]) => void) => {
    onChats(mockChats);
    return () => {};
  },
  sendPlanMessage: (...a: any[]) => mockSend(...a),
  newPlanMessageId: () => `m${++mockIds}`,
  markPlanChatRead: (...a: any[]) => mockRead(...a),
}));

import PlanChat from '../../app/extra/planChat';
import Messages from '../../app/extra/messages';
import MessageBubble from '../chat/MessageBubble';

const HOUR = 3_600_000;
const at = (minute: number) => new Date(2026, 11, 22, 13, minute).getTime();
const sofia = { id: 'sofia', name: 'Sofía O.' };
const say = (id: string, sender: object, minute: number) => ({ id, sender, text: `Mensaje ${id}`, timestamp: at(minute) });
const plan = (extra: object = {}) => ({
  id: 'p1', title: 'Tacos', startsAt: new Date(Date.now() + HOUR).toISOString(), startsTz: 'America/Tijuana',
  status: 'active', attendeeCount: 3, myStatus: 'going', ...extra,
});

let tree: TestRenderer.ReactTestRenderer;
let alert: any;
const render = (element: React.ReactElement) => act(async () => { tree = TestRenderer.create(element); });
const byId = (testID: string) => tree.root.findAll((node) => node.props.testID === testID)[0];
const texts = (node: any): string[] =>
  typeof node === 'string' ? [node] : [node].flat().flatMap((item) => item?.children?.flatMap(texts) ?? []);
const shown = () => texts(tree.toJSON()).join('\n');

beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockRead.mockResolvedValue(undefined);
  mockSend.mockReset().mockResolvedValue(undefined);
  mockIds = 0;
  mockPlanId = 'p1';
  mockChat = { plan: plan(), messages: [say('1', sofia, 10), say('2', sofia, 11), say('3', { id: 'yo', name: 'Yo' }, 12)] };
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('pantalla del chat del plan', () => {
  it('dice quién escribe: nombre en el primero de sus mensajes seguidos y foto en el último', async () => {
    await render(<PlanChat />);
    const [own, second, first] = tree.root.findAllByType(MessageBubble).map((node) => node.props);
    expect(own).toMatchObject({ own: true, author: undefined, onLongPress: undefined });
    expect(second.author).toMatchObject({ name: 'Sofía O.', first: false, last: true });
    expect(first.author).toMatchObject({ name: 'Sofía O.', first: true, last: false });
    expect(mockRead).toHaveBeenCalledWith('p1');
  });

  it('un mensaje ajeno se puede reportar o bloquear a quien lo escribió', async () => {
    await render(<PlanChat />);
    act(() => tree.root.findAllByType(MessageBubble)[1].props.onLongPress());
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Mensaje de Sofía O.');
    buttons[0].onPress();
    expect(mockReport).toHaveBeenCalledWith('plan_message', '2', 'Reportar mensaje');
    buttons[1].onPress();
    expect(mockBlock).toHaveBeenCalledWith('sofia', 'Sofía O.', expect.any(Function));
  });

  it('si falla la red devuelve el texto; si ya no puede escribir, vuelve a leer y lo dice', async () => {
    await render(<PlanChat />);
    const send = async () => {
      act(() => byId('plan-chat-input').props.onChangeText('Voy'));
      await act(async () => byId('plan-chat-send').props.onPress());
    };
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await send();
    expect(byId('plan-chat-input').props.value).toBe('Voy');
    expect(alert).toHaveBeenCalledWith('No se pudo enviar', expect.any(String));

    mockSend.mockRejectedValueOnce({ code: '42501' });
    mockChat = { plan: plan({ myStatus: 'removed' }), messages: [] };
    await send();
    expect(mockSubscribe).toHaveBeenCalledTimes(2);
    expect(byId('plan-chat-no-access')).toBeDefined();
    expect(alert).toHaveBeenLastCalledWith('No se pudo enviar', 'Este chat ya no acepta tus mensajes.');
  });

  const write = (value: string) => act(async () => byId('plan-chat-input').props.onChangeText(value));
  const press = () => act(async () => byId('plan-chat-send').props.onPress());
  const field = () => byId('plan-chat-input').props.value;
  // Vuelve a la pantalla y el chat trae, además, ese mensaje propio.
  const arrives = (id: string) => {
    mockChat = { plan: plan(), messages: [...mockChat.messages, say(id, { id: 'yo', name: 'Yo' }, 13)] };
    mockFocus += 1;
    return act(async () => tree.update(<PlanChat />));
  };

  it('reintentar el mismo texto reusa el id; otro texto, otro plan o repetirlo ya enviado, no', async () => {
    await render(<PlanChat />);
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await write('Voy');
    await press();
    await press();
    await write('Voy');
    await press();
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await write('Uno');
    await press();
    await write('Dos');
    await press();
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await write('Tres');
    await press();
    mockPlanId = 'p2';
    await act(async () => tree.update(<PlanChat />));
    await press();
    expect(mockSend.mock.calls).toEqual([
      ['p1', 'Voy', 'm1'], ['p1', 'Voy', 'm1'], ['p1', 'Voy', 'm2'],
      ['p1', 'Uno', 'm3'], ['p1', 'Dos', 'm4'], ['p1', 'Tres', 'm5'], ['p2', 'Tres', 'm6'],
    ]);
  });

  it('si el mensaje sí había llegado, lo quita del campo y conserva lo demás', async () => {
    mockSend.mockRejectedValue(new Error('sin red'));
    await render(<PlanChat />);
    await write('Voy');
    await press();
    await write('Voy\n¿Y tú?');
    await arrives('m1');
    expect(field()).toBe('¿Y tú?');
  });

  it('si ya se ve en el chat cuando falla la respuesta, no avisa ni regresa el texto', async () => {
    let fail!: (error: Error) => void;
    mockSend.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await render(<PlanChat />);
    await write('Voy');
    act(() => void byId('plan-chat-send').props.onPress());
    await arrives('m1');
    await act(async () => fail(new Error('sin red')));
    expect(alert).not.toHaveBeenCalled();
    expect(field()).toBe('');
  });

  it('al volver a la pantalla se da cuenta de que ya no va', async () => {
    await render(<PlanChat />);
    mockChat = { plan: plan({ myStatus: 'left' }), messages: [] };
    mockFocus += 1;
    await act(async () => tree.update(<PlanChat />));
    expect(byId('plan-chat-no-access')).toBeDefined();
    expect(byId('plan-chat-input')).toBeUndefined();
  });

  it('al llegar arriba pide los mensajes anteriores hasta que no hay más', async () => {
    await render(<PlanChat />);
    const reachTop = () => act(async () => byId('plan-chat-list').props.onEndReached());
    await reachTop();
    expect(mockSubscribe).toHaveBeenLastCalledWith(6);
    const calls = mockSubscribe.mock.calls.length;
    await reachTop();
    expect(mockSubscribe).toHaveBeenCalledTimes(calls);
  });

  it('si no cargan los anteriores conserva lo que hay, lo dice y deja reintentar', async () => {
    await render(<PlanChat />);
    const loaded = mockChat;
    mockChat = null;
    await act(async () => byId('plan-chat-list').props.onEndReached());
    expect(tree.root.findAllByType(MessageBubble)).toHaveLength(3);
    mockChat = loaded;
    await act(async () => tree.root.findAll((node) => node.props.title === 'Reintentar')[0].props.onPress());
    expect(mockSubscribe).toHaveBeenLastCalledWith(6);
    expect(byId('plan-chat-stale')).toBeUndefined();
  });

  it('cerrado se lee pero no se escribe', async () => {
    mockChat.plan = plan({ startsAt: new Date(Date.now() - 25 * HOUR).toISOString() });
    await render(<PlanChat />);
    expect(byId('plan-chat-closed')).toBeDefined();
    expect(byId('plan-chat-input')).toBeUndefined();
    expect(tree.root.findAllByType(MessageBubble)).toHaveLength(3);
  });

  it('sin el plan dice que ya no está disponible y no marca nada como leído', async () => {
    mockChat = { plan: null, messages: [] };
    await render(<PlanChat />);
    expect(shown()).toContain('Este plan ya no está disponible.');
    expect(mockRead).not.toHaveBeenCalled();
  });
});

describe('Mensajes', () => {
  const chats = [
    { planId: 'p1', title: 'Tacos', category: 'food', unread: 3, last: { text: 'Pido mesa', senderId: 'sofia', senderName: 'Sofía O.', timestamp: at(1) } },
    { planId: 'p2', title: 'Cine', category: 'outing', unread: 0, last: null },
  ];
  const person = { id: 'diego', name: 'Diego', lastMessage: 'Va', timestamp: 1, unreadCount: 0 };

  it('separa los chats de planes de las personas, y buscar cubre los dos', async () => {
    mockChats = chats;
    mockConversations = [person];
    await render(<Messages />);
    expect(shown()).toContain('Tus planes');
    expect(shown()).toContain('Sofía O.: Pido mesa');
    act(() => byId('messages-plan-p1').props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/extra/planChat', params: { planId: 'p1' } });

    act(() => tree.root.findAll((node) => node.props.placeholder === 'Buscar conversaciones')[0].props.onChangeText('mesa'));
    expect(byId('messages-plan-p1')).toBeDefined();
    expect(byId('messages-plan-p2')).toBeUndefined();
    expect(byId('messages-item-diego')).toBeUndefined();
  });

  it('buscar en los planes no distingue acentos, espacios al final ni el orden de las palabras', async () => {
    mockChats = [{ ...chats[0], title: 'Café en la Revolución' }, chats[1]];
    mockConversations = [];
    await render(<Messages />);
    const search = (text: string) =>
      act(() => tree.root.findAll((node) => node.props.placeholder === 'Buscar conversaciones')[0].props.onChangeText(text));
    for (const text of ['cafe', 'Café ', 'revolucion cafe', 'sofia mesa']) {
      search(text);
      expect(byId('messages-plan-p1')).toBeDefined();
      expect(byId('messages-plan-p2')).toBeUndefined();
    }
    search('   ');
    expect(byId('messages-plan-p2')).toBeDefined();
    search('pedro');
    expect(byId('messages-plan-p1')).toBeUndefined();
  });

  it('si solo fallan las personas, lo dice arriba de los planes', async () => {
    mockChats = chats;
    mockConversations = [];
    mockError = 'No pudimos cargar tus conversaciones.';
    await render(<Messages />);
    mockError = null;
    expect(byId('messages-plan-p1')).toBeDefined();
    expect(byId('messages-people-error')).toBeDefined();
  });

  it('sin chats de planes la lista no lleva títulos', async () => {
    mockChats = [];
    mockConversations = [person];
    await render(<Messages />);
    expect(byId('messages-item-diego')).toBeDefined();
    expect(shown()).not.toContain('Personas');
  });
});
