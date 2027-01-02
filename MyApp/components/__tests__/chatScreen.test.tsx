import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockParams: { friendId: string; friendName?: string; draft?: string } = { friendId: 'diego', friendName: 'Diego' };
// Como el de verdad: corre al tomar el foco y, con la pantalla a la vista, cada vez que cambia el efecto.
let mockFocused = true;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) =>
    require('react').useEffect(() => (mockFocused ? effect() : undefined), [effect, mockFocused]),
  useRouter: () => ({ back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => [{ user: { id: 'yo' }, isLoading: false }] }));
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: [], addBlocked: jest.fn() }) }));
const mockConfirmBlock = jest.fn();
jest.mock('../../hooks/useModeration', () => ({
  useModeration: () => ({ openReportMenu: jest.fn(), confirmBlock: mockConfirmBlock }),
}));
jest.mock('../../services/moderationService', () => ({ excludeBlocked: (items: unknown[]) => items }));
let mockProfile: { name: string; photo?: string } | null = null;
jest.mock('../../services/userService', () => ({ getUserProfile: () => Promise.resolve(mockProfile) }));
const mockMarkNotifications = jest.fn<(...args: unknown[]) => Promise<void>>();
const mockMarkMessages = jest.fn<(...args: unknown[]) => Promise<void>>();
jest.mock('../../services/notificationService', () => ({
  markChatNotificationsRead: (...args: unknown[]) => mockMarkNotifications(...args),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

const mockSend = jest.fn<(...args: unknown[]) => Promise<void>>();
let mockIds = 0;
jest.mock('../../services/chatService', () => ({
  newMessageId: () => `m${++mockIds}`,
  MAX_MESSAGE: 4000,
  sendMessage: (...args: unknown[]) => mockSend(...args),
  getOrCreateDirectSession: jest.fn(),
  markMessagesAsRead: (...args: unknown[]) => mockMarkMessages(...args),
}));

const INITIAL = [
  { id: '1', from: 'diego', text: 'El primero', timestamp: new Date(2026, 11, 22, 13, 20).getTime() },
  { id: '2', from: 'yo', text: 'El último', timestamp: new Date(2026, 11, 23, 9, 5).getTime() },
];
let mockMessages = INITIAL;
const mockLoadOlder = jest.fn();
const mockReload = jest.fn();
let mockError: string | null = null;
jest.mock('../../hooks/useDirectChat', () => ({
  useDirectChat: () => ({
    sessionId: 's1', setSessionId: jest.fn(), messages: mockMessages, loading: false, error: mockError,
    reload: mockReload, loadOlder: mockLoadOlder,
  }),
}));

import ChatScreen from '../../app/extra/chat';
import LoadFailure from '../common/LoadFailure';
import MessageBubble from '../chat/MessageBubble';
import Person from '../ui/Person';

let tree: TestRenderer.ReactTestRenderer;

beforeEach(async () => {
  mockIds = 0;
  mockMessages = INITIAL;
  mockFocused = true;
  mockMarkMessages.mockReset().mockResolvedValue(undefined);
  mockMarkNotifications.mockReset().mockResolvedValue(undefined);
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
    expect(mockSend).toHaveBeenCalledWith('s1', 'yo', 'Hola', 'm1');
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

  it('si falla el envío y ya escribía otro mensaje, conserva los dos', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let fail!: (error: Error) => void;
    mockSend.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await write('Hola');
    // Sin esperar al envío, que sigue en vuelo.
    act(() => void button('chat-send').props.onPress());
    await write('¿Vienes?');
    await act(async () => fail(new Error('sin red')));
    expect(tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.value).toBe('Hola\n¿Vienes?');
  });

  const input = () => tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.value;
  const arrives = (id: string, text: string) => {
    mockMessages = [...INITIAL, { id, from: 'yo', text, timestamp: Date.now() }];
    return act(async () => tree.update(<ChatScreen />));
  };

  it('reintentar el mismo texto reusa el id; otro texto, o repetirlo ya enviado, no', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const send = () => act(async () => button('chat-send').props.onPress());
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await write('Hola');
    await send();
    await send();
    await write('Hola');
    await send();
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await write('Uno');
    await send();
    await write('Dos');
    await send();
    expect(mockSend.mock.calls.map((call) => call.slice(2))).toEqual([
      ['Hola', 'm1'], ['Hola', 'm1'], ['Hola', 'm2'], ['Uno', 'm3'], ['Dos', 'm4'],
    ]);
  });

  it('si el mensaje sí había llegado, lo quita del campo y conserva lo demás', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSend.mockRejectedValue(new Error('sin red'));
    await write('Hola');
    await act(async () => button('chat-send').props.onPress());
    await write('Hola\n¿Vienes?');
    await arrives('m1', 'Hola');
    expect(input()).toBe('¿Vienes?');
  });

  it('si ya se ve en el chat cuando falla la respuesta, no avisa ni regresa el texto', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    let fail!: (error: Error) => void;
    mockSend.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await write('Hola');
    act(() => void button('chat-send').props.onPress());
    await arrives('m1', 'Hola');
    await act(async () => fail(new Error('sin red')));
    expect(alert).not.toHaveBeenCalled();
    expect(input()).toBe('');
  });

  it('marca como leído lo que llega con el chat a la vista', async () => {
    expect(mockMarkMessages.mock.calls).toEqual([['s1', 'yo']]);
    expect(mockMarkNotifications.mock.calls).toEqual([['yo', 's1']]);
    mockMessages = [...INITIAL, { id: '3', from: 'diego', text: '¿Vienes?', timestamp: Date.now() }];
    await act(async () => tree.update(<ChatScreen />));
    expect(mockMarkMessages).toHaveBeenCalledTimes(2);
    expect(mockMarkNotifications).toHaveBeenCalledTimes(2);
  });

  it('debajo de otra pantalla no da por leído lo que llega; al volver, sí', async () => {
    mockFocused = false;
    mockMessages = [...INITIAL, { id: '3', from: 'diego', text: '¿Vienes?', timestamp: Date.now() }];
    await act(async () => tree.update(<ChatScreen />));
    expect(mockMarkMessages).toHaveBeenCalledTimes(1);
    expect(mockMarkNotifications).toHaveBeenCalledTimes(1);
    mockFocused = true;
    await act(async () => tree.update(<ChatScreen />));
    expect(mockMarkMessages).toHaveBeenCalledTimes(2);
    expect(mockMarkNotifications).toHaveBeenCalledTimes(2);
  });

  it('no deja escribir más de lo que acepta la base', () => {
    expect(tree.root.findAllByProps({ testID: 'chat-input' })[0]!.props.maxLength).toBe(4000);
  });

  it('al llegar al final de la lista pide los mensajes anteriores', () => {
    act(() => tree.root.findAllByProps({ testID: 'chat-list' })[0]!.props.onEndReached());
    expect(mockLoadOlder).toHaveBeenCalledTimes(1);
  });

  it('si falla la carga con mensajes a la vista, los deja y ofrece reintentar', async () => {
    mockError = 'No pudimos cargar los mensajes.';
    let failedTree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      failedTree = TestRenderer.create(<ChatScreen />);
    });
    mockError = null;
    expect(failedTree.root.findAllByType(MessageBubble)).toHaveLength(2);
    act(() => failedTree.root.findByType(LoadFailure).props.onRetry());
    expect(mockReload).toHaveBeenCalledTimes(1);
    act(() => failedTree.unmount());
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

  it('abierto desde un push, sin nombre en la ruta, usa el del perfil', async () => {
    delete mockParams.friendName;
    mockProfile = { name: 'Diego Ruiz', photo: 'https://foto' };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let pushTree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      pushTree = TestRenderer.create(<ChatScreen />);
    });
    const { name, photo } = pushTree.root.findByType(Person).props;
    expect([name, photo]).toEqual(['Diego Ruiz', 'https://foto']);

    act(() => pushTree.root.findAllByType(MessageBubble)[1]!.props.onLongPress());
    alert.mock.lastCall![2]!.find(({ text }) => text === 'Bloquear usuario')!.onPress!();
    expect(mockConfirmBlock).toHaveBeenCalledWith('diego', 'Diego Ruiz', expect.any(Function));
    act(() => pushTree.unmount());
    mockParams.friendName = 'Diego';
    mockProfile = null;
  });
});
