import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ questionId: 'q1', answerId: 'a1' }),
  useFocusEffect: () => {},
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));
jest.mock('../moderation/ModerationActions', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Person', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

const mockAlert: any = jest.fn();
jest.mock('../../utils/alerts', () => ({ Alert: { alert: (...a: any[]) => mockAlert(...a) } }));
const mockSend: any = jest.fn();
jest.mock('../../services/forumService', () => ({
  createAnswer: (...a: any[]) => mockSend(...a),
  addAnswerComment: (...a: any[]) => mockSend(...a),
  toggleAnswerLike: jest.fn(),
}));
const mockReload: any = jest.fn();
const mockAuthor = { id: 'u2', name: 'Ana', photo: '' };
jest.mock('../../hooks/useQuestionDetail', () => ({
  useQuestionDetail: () => ({ question: { id: 'q1', title: '¿?', user: mockAuthor }, answers: [], loadAnswers: mockReload }),
}));
jest.mock('../../hooks/useAnswerDetail', () => ({
  useAnswerDetail: () => ({ answer: { id: 'a1', userId: 'u2', content: 'x', likes: 0, user: mockAuthor }, comments: [], loadComments: mockReload }),
}));

import AnswerDetailScreen from '../../app/extra/answerDetail';
import QuestionDetailScreen from '../../app/extra/questionDetail';
import MessageBar from '../ui/MessageBar';
import { ObjectionableContentError } from '../../utils/contentFilter';

// La primera vez se transforma medio React Native.
jest.setTimeout(20000);

let mounted: TestRenderer.ReactTestRenderer | undefined;
beforeEach(() => {
  jest.clearAllMocks();
  mockSend.mockReset().mockResolvedValue('nuevo');
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  act(() => mounted?.unmount());
  mounted = undefined;
});

describe.each([
  ['respuesta', QuestionDetailScreen, 'q1'],
  ['comentario', AnswerDetailScreen, 'a1'],
])('enviar %s', (_name, Screen, target) => {
  const open = async () => {
    await act(async () => { mounted = TestRenderer.create(<Screen />); });
    const bar = () => mounted!.root.findByType(MessageBar).props;
    return { bar, type: (text: string) => act(() => bar().onChangeText(text)) };
  };

  it('un doble toque la envía una sola vez', async () => {
    let finish: (id: string) => void = () => {};
    mockSend.mockReturnValue(new Promise<string>((resolve) => { finish = resolve; }));
    const { bar, type } = await open();
    type(' Hola ');
    await act(async () => { const { onSend } = bar(); onSend(); onSend(); });
    await act(async () => { bar().onSend(); });
    expect(mockSend.mock.calls).toEqual([[target, 'Hola', 'yo']]);
    expect(mockReload).not.toHaveBeenCalled();
    await act(async () => finish('nuevo'));
    expect(bar().value).toBe('');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('si falla avisa, regresa el texto junto a lo nuevo y deja enviar otra vez', async () => {
    let fail: (error: Error) => void = () => {};
    mockSend.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject; }));
    const { bar, type } = await open();
    type('Hola');
    await act(async () => { bar().onSend(); });
    type('otra');
    await act(async () => fail(new Error('sin red')));
    expect(mockAlert).toHaveBeenCalledWith('No se pudo enviar', 'Revisa tu conexión e inténtalo de nuevo.');
    expect(bar().value).toBe('Hola\notra');
    await act(async () => { bar().onSend(); });
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(bar().value).toBe('');
  });

  it('con lenguaje ofensivo dice por qué y conserva el texto', async () => {
    mockSend.mockRejectedValueOnce(new ObjectionableContentError());
    const { bar, type } = await open();
    type('Hola');
    await act(async () => { bar().onSend(); });
    expect(mockAlert).toHaveBeenCalledWith('Contenido no permitido', expect.stringContaining('ofensivo'));
    expect(bar().value).toBe('Hola');
  });
});
