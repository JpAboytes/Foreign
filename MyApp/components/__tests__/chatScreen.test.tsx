import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockParams: { friendId: string; friendName: string; draft?: string } = { friendId: 'diego', friendName: 'Diego' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => [{ user: { id: 'yo' }, isLoading: false }] }));
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: [], addBlocked: jest.fn() }) }));
jest.mock('../../hooks/useModeration', () => ({
  useModeration: () => ({ openReportMenu: jest.fn(), confirmBlock: jest.fn() }),
}));
jest.mock('../../services/moderationService', () => ({ excludeBlocked: (items: unknown[]) => items }));
jest.mock('../../services/userService', () => ({ getUserProfile: () => Promise.resolve(null) }));
jest.mock('../../services/notificationService', () => ({ markChatNotificationsRead: () => Promise.resolve() }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

const mockSend = jest.fn<(...args: unknown[]) => Promise<void>>();
jest.mock('../../services/chatService', () => ({
  sendMessage: (...args: unknown[]) => mockSend(...args),
  getOrCreateDirectSession: jest.fn(),
  markMessagesAsRead: () => Promise.resolve(),
}));

const mockMessages = [
  { id: '1', from: 'diego', text: 'El primero', timestamp: new Date(2026, 11, 22, 13, 20).getTime() },
  { id: '2', from: 'yo', text: 'El último', timestamp: new Date(2026, 11, 23, 9, 5).getTime() },
];
jest.mock('../../hooks/useDirectChat', () => ({
  useDirectChat: () => ({
    sessionId: 's1', setSessionId: jest.fn(), messages: mockMessages, loading: false, error: null, reload: jest.fn(),
  }),
}));

import ChatScreen from '../../app/extra/chat';
import MessageBubble from '../chat/MessageBubble';

let tree: TestRenderer.ReactTestRenderer;

beforeEach(async () => {
  mockSend.mockReset().mockResolvedValue(undefined);
  await act(async () => {
    tree = TestRenderer.create(<ChatScreen />);
  });
});
afterEach(() => {
  act(() => tree.unmount());
});

const button = (testID: string) => tree.root.findAllByProps({ testID, accessibilityRole: 'button' })[0]!;
const write = (text: string) =>
  act(async () => tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.onChangeText(text));

describe('pantalla de chat', () => {
  it('muestra primero lo más nuevo, con su hora y su día', () => {
    const bubbles = tree.root.findAllByType(MessageBubble).map(({ props }) => [props.text, props.own, props.time]);
    expect(bubbles).toEqual([
      ['El último', true, '9:05 a.m.'],
      ['El primero', false, '1:20 p.m.'],
    ]);
    expect(tree.root.findAllByType(MessageBubble).every(({ props }) => !!props.day)).toBe(true);
  });

  it('solo los mensajes ajenos se pueden reportar o bloquear', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const [own, other] = tree.root.findAllByType(MessageBubble);
    expect(own!.props.onLongPress).toBeUndefined();
    act(() => other!.props.onLongPress());
    expect(alert.mock.calls[0]![2]!.map(({ text }) => text)).toEqual(['Reportar mensaje', 'Bloquear usuario', 'Cancelar']);
  });

  it('envía el texto sin espacios y limpia el campo', async () => {
    expect(button('chat-send').props.disabled).toBe(true);
    await write('  Hola  ');
    await act(async () => button('chat-send').props.onPress());
    expect(mockSend).toHaveBeenCalledWith('s1', 'yo', 'Hola');
    expect(tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.value).toBe('');
  });

  it('si falla el envío devuelve el texto al campo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSend.mockRejectedValue(new Error('sin red'));
    await write('Hola');
    await act(async () => button('chat-send').props.onPress());
    expect(tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.value).toBe('Hola');
    expect(alert).toHaveBeenCalledWith('No se pudo enviar', expect.any(String));
  });

  it('un borrador queda escrito, pero no se envía solo', async () => {
    mockParams.draft = 'Hola, vi tu publicación en Otay. ¿Sigue disponible?';
    let draftTree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      draftTree = TestRenderer.create(<ChatScreen />);
    });
    expect(draftTree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.value).toBe(mockParams.draft);
    expect(mockSend).not.toHaveBeenCalled();
    act(() => draftTree.unmount());
    delete mockParams.draft;
  });
});
