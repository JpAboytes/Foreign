import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockBack: any = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: () => mockBack() }),
  useLocalSearchParams: () => ({ questionId: 'q1', answerId: 'a1' }),
  useFocusEffect: () => {},
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockIds}` }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));
jest.mock('../moderation/ModerationActions', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Person', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

const mockAlert: any = jest.fn();
jest.mock('../../utils/alerts', () => ({ Alert: { alert: (...a: any[]) => mockAlert(...a) } }));
const mockSend: any = jest.fn();
const mockLike: any = jest.fn();
const mockSetLiked: any = jest.fn();
const mockSetAnswer: any = jest.fn();
jest.mock('../../services/forumService', () => ({
  createAnswer: (...a: any[]) => mockSend(...a),
  addAnswerComment: (...a: any[]) => mockSend(...a),
  toggleAnswerLike: (...a: any[]) => mockLike(...a),
}));
const mockReload: any = jest.fn();
const mockHide: any = jest.fn();
const mockAuthor = { id: 'u2', name: 'Ana', photo: '' };
const mockReplies = ['u2', 'u3'].map((id) => ({ id: `r${id}`, userId: id, content: 'x', user: { ...mockAuthor, id } }));
jest.mock('../../hooks/useQuestionDetail', () => ({
  useQuestionDetail: () => ({ question: { id: 'q1', title: '¿?', user: mockAuthor }, answers: mockReplies, loadAnswers: mockReload, hideAuthor: mockHide }),
}));
jest.mock('../../hooks/useAnswerDetail', () => ({
  useAnswerDetail: () => ({ answer: { id: 'a1', userId: 'u2', content: 'x', likes: 0, user: mockAuthor }, comments: mockReplies, loadComments: mockReload, hideAuthor: mockHide, isLiked: false, setIsLiked: mockSetLiked, setAnswer: mockSetAnswer }),
}));

import AnswerDetailScreen from '../../app/extra/answerDetail';
import QuestionDetailScreen from '../../app/extra/questionDetail';
import ModerationActions from '../moderation/ModerationActions';
import MessageBar from '../ui/MessageBar';
import { ObjectionableContentError } from '../../utils/contentFilter';

// La primera vez se transforma medio React Native.
jest.setTimeout(20000);

let mounted: TestRenderer.ReactTestRenderer | undefined;
beforeEach(() => {
  jest.clearAllMocks();
  mockIds = 0;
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

  it('al bloquear quita lo de esa persona, y regresa si también escribió lo que se está viendo', async () => {
    await open();
    const block = (authorId: string) =>
      act(() =>
        mounted!.root
          .findAllByType(ModerationActions)
          .filter(({ props }) => props.authorId === authorId)
          .at(-1)!
          .props.onBlocked(authorId)
      );
    block('u3');
    expect(mockHide.mock.calls).toEqual([['u3']]);
    expect(mockBack).not.toHaveBeenCalled();
    block('u2');
    expect(mockHide).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('un doble toque la envía una sola vez', async () => {
    let finish: (id: string) => void = () => {};
    mockSend.mockReturnValue(new Promise<string>((resolve) => { finish = resolve; }));
    const { bar, type } = await open();
    type(' Hola ');
    await act(async () => { const { onSend } = bar(); onSend(); onSend(); });
    await act(async () => { bar().onSend(); });
    expect(mockSend.mock.calls).toEqual([[target, 'Hola', 'yo', 'id1']]);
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

  it('reintentar igual reusa el id; si cambia el texto o ya se envió, usa otro', async () => {
    mockSend.mockRejectedValueOnce(new Error('sin red')).mockRejectedValueOnce(new Error('sin red'));
    const { bar, type } = await open();
    const send = () => act(async () => { bar().onSend(); });
    type('Hola');
    await send();
    await send();
    expect(bar().value).toBe('Hola');
    await send();
    type('Hola');
    await send();
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    type('Adiós');
    await send();
    type('Adiós a todos');
    await send();
    expect(mockSend.mock.calls.map((call: any[]) => call[3])).toEqual(['id1', 'id1', 'id1', 'id2', 'id3', 'id4']);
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

describe('me gusta de una respuesta', () => {
  const tapLike = async () => {
    await act(async () => { mounted = TestRenderer.create(<AnswerDetailScreen />); });
    const [heart] = mounted!.root.findAll((node) => node.props.accessibilityLabel === 'Dar me gusta' && !!node.props.onPress);
    await act(async () => { await heart!.props.onPress(); });
  };

  it('al guardarse prende el corazón y suma uno', async () => {
    mockLike.mockResolvedValue(undefined);
    await tapLike();
    expect(mockLike).toHaveBeenCalledWith('a1', 'yo', false);
    expect(mockSetLiked).toHaveBeenCalledWith(true);
    expect(mockSetAnswer).toHaveBeenCalledWith(expect.objectContaining({ likes: 1 }));
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it('si falla avisa y no lo prende', async () => {
    mockLike.mockRejectedValue(new Error('sin red'));
    await tapLike();
    expect(mockSetLiked).not.toHaveBeenCalled();
    expect(mockAlert).toHaveBeenCalledWith('No se guardó tu «me gusta»', 'Revisa tu conexión e inténtalo de nuevo.');
  });
});
