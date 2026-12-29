import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { AccessibilityInfo, BackHandler } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof React>('react').useEffect(effect, [effect]),
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockIds}` }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: { 'home-outline': 1 } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => mockBlocked }));
jest.mock('../moderation/ModerationActions', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Person', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../services/analyticsService', () => ({ track: jest.fn() }));
jest.mock('../../services/moderationService', () => ({
  excludeBlocked: (items: unknown[]) => items,
  getBlockedIds: () => Promise.resolve([]),
}));
const mockBlocked = { blockedIds: [], addBlocked: jest.fn(), ready: true };

const mockSearch: any = jest.fn();
const mockCategories: any = jest.fn();
const mockCreate: any = jest.fn();
jest.mock('../../services/forumService', () => ({
  QUESTION_MAX_LENGTH: 300,
  searchQuestions: (...a: any[]) => mockSearch(...a),
  getCategories: () => mockCategories(),
  getQuestionDetail: () => Promise.resolve(null),
  createQuestion: (...a: any[]) => mockCreate(...a),
}));

import ForumScreen from '../../app/(drawer)/(tabs)/forum';
import NewQuestionScreen from '../../app/extra/newQuestion';
import { ObjectionableContentError } from '../../utils/contentFilter';

// La primera vez se transforma medio React Native.
jest.setTimeout(20000);

const question = {
  id: 'q1', title: '¿Dónde rento?', category: 'vivienda', timestamp: new Date().toISOString(),
  user: { id: 'u2', name: 'Ana', photo: '' }, answerCount: 1,
};
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 320)); });

let mounted: TestRenderer.ReactTestRenderer | undefined;
afterEach(() => {
  act(() => mounted?.unmount());
  mounted = undefined;
});

async function render(element: React.ReactElement) {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(element); });
  mounted = renderer;
  const one = (props: any) => renderer.root.findAll((node) => Object.keys(props).every((k) => node.props[k] === props[k]))[0];
  const all = () =>
    renderer.root
      .findAll((node) => (node.type as unknown) === 'Text')
      .flatMap((node) => node.children.filter((child) => typeof child === 'string'))
      .join('\n');
  return {
    renderer,
    text: all,
    id: (testID: string) => one({ testID }),
    press: (props: any) => act(async () => { one(props).props.onPress(); }),
    type: (testID: string, value: string) => act(async () => { one({ testID }).props.onChangeText(value); }),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIds = 0;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  mockParams = {};
  mockSearch.mockResolvedValue({ questions: [question], next: null });
  mockCategories.mockResolvedValue([
    { slug: 'vivienda', name: 'Vivienda', icon: 'home-outline', isActive: true },
    { slug: 'nueva', name: 'Nueva', icon: 'no-existe', isActive: true },
    { slug: 'vieja', name: 'Vieja', icon: 'home-outline', isActive: false },
  ]);
  mockCreate.mockReset();
});

describe('Foro', () => {
  it('muestra la categoría, ofrece solo las activas y «Responder» abre con el teclado listo', async () => {
    const screen = await render(<ForumScreen />);
    expect(screen.id('forum-category-nueva')).toBeTruthy();
    expect(screen.id('forum-category-vieja')).toBeUndefined();
    await screen.press({ accessibilityLabel: 'Responder a Ana', accessibilityRole: 'button' });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/extra/questionDetail', params: { questionId: 'q1', reply: '1' } });
  });

  it('sin resultados ofrece preguntar eso y buscar en todas; atrás limpia la búsqueda', async () => {
    let back: (() => boolean | null | undefined) | undefined;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      back = handler as typeof back;
      return { remove: () => { back = undefined; } } as any;
    });
    const screen = await render(<ForumScreen />);
    expect(screen.id('forum-ask')).toBeTruthy();
    mockSearch.mockResolvedValue({ questions: [], next: null });
    await screen.press({ testID: 'forum-category-vivienda' });
    expect(screen.text()).toContain('Todavía no hay preguntas de Vivienda.');

    await screen.type('forum-search', 'lavandería ');
    await flush();
    expect(screen.text()).toContain('Nadie ha preguntado por “lavandería” en Vivienda.');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Nadie ha preguntado por “lavandería” en Vivienda.');
    expect(screen.id('forum-ask')).toBeUndefined();
    await screen.press({ title: 'Preguntar esto' });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/extra/newQuestion', params: { category: 'vivienda', text: 'lavandería' } });

    await screen.press({ title: 'Buscar en todas' });
    expect(mockSearch).toHaveBeenLastCalledWith({ query: 'lavandería', category: null });

    await act(async () => { expect(back!()).toBe(true); });
    expect(screen.id('forum-search').props.value).toBe('');
    expect(back).toBeUndefined();
  });

  it('al volver de publicar elige la categoría, limpia la búsqueda y recarga una vez', async () => {
    const screen = await render(<ForumScreen />);
    await screen.type('forum-search', 'algo');
    await flush();
    mockSearch.mockClear();
    mockParams = { published: '1', category: 'vivienda' };
    await act(async () => { screen.renderer.update(<ForumScreen />); });
    expect(mockSearch.mock.calls).toEqual([[{ query: '', category: 'vivienda' }]]);
    expect(screen.id('forum-search').props.value).toBe('');
  });
});

describe('Foro con fallas parciales', () => {
  it('si no se pudo recargar al volver de publicar, lo dice y deja reintentar', async () => {
    const screen = await render(<ForumScreen />);
    await screen.press({ testID: 'forum-category-vivienda' });
    mockSearch.mockRejectedValueOnce(new Error('x'));
    mockParams = { published: '2', category: 'vivienda' };
    await act(async () => { screen.renderer.update(<ForumScreen />); });
    expect(screen.id('forum-refresh-error')).toBeTruthy();
    expect(screen.text()).toContain('No pudimos cargar las preguntas.');
    await screen.press({ title: 'Reintentar' });
    expect(screen.id('forum-refresh-error')).toBeUndefined();
  });

  it('si fallan las categorías lo dice y se pueden volver a pedir', async () => {
    mockCategories.mockRejectedValueOnce(new Error('x'));
    const screen = await render(<ForumScreen />);
    expect(screen.text()).toContain('No pudimos cargar las categorías.');
    await screen.press({ title: 'Reintentar' });
    expect(screen.id('forum-category-vivienda')).toBeTruthy();
  });
});

describe('Nueva pregunta', () => {
  it('no publica sin texto ni categoría y dice qué falta', async () => {
    const screen = await render(<NewQuestionScreen />);
    await screen.press({ testID: 'new-question-submit' });
    expect(screen.text()).toContain('Escribe tu pregunta.');
    expect(screen.text()).toContain('Elige una categoría para publicar.');
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('llega con el texto y la categoría, y al publicar regresa al foro', async () => {
    mockParams = { text: '¿Lavandería?', category: 'vivienda' };
    mockCreate.mockResolvedValue('q9');
    const screen = await render(<NewQuestionScreen />);
    expect(screen.text()).toContain('12 de 300');
    await screen.press({ testID: 'new-question-submit' });
    await screen.press({ testID: 'new-question-submit' });
    expect(mockCreate.mock.calls).toEqual([['¿Lavandería?', 'vivienda', 'yo', 'id1']]);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      pathname: '/(drawer)/(tabs)/forum',
      params: { category: 'vivienda', published: expect.any(String) },
    });
  });

  it('si falla avisa, conserva el texto y deja intentar otra vez', async () => {
    mockParams = { text: '¿Lavandería?', category: 'vivienda' };
    mockCreate.mockRejectedValueOnce(new Error('sin red')).mockRejectedValueOnce(new ObjectionableContentError());
    const screen = await render(<NewQuestionScreen />);
    await screen.press({ testID: 'new-question-submit' });
    expect(screen.text()).toContain('No se pudo publicar. Tu pregunta sigue aquí; inténtalo otra vez.');
    expect(screen.id('new-question-text').props.value).toBe('¿Lavandería?');
    await screen.press({ testID: 'new-question-submit' });
    expect(screen.text()).toContain('lenguaje ofensivo');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('reintentar igual reusa el id; si cambia el texto o la categoría, usa otro', async () => {
    mockParams = { text: '¿Lavandería?', category: 'vivienda' };
    mockCreate.mockRejectedValue(new Error('sin red'));
    const screen = await render(<NewQuestionScreen />);
    const publish = () => screen.press({ testID: 'new-question-submit' });
    await publish();
    await screen.type('new-question-text', ' ¿Lavandería? ');
    await publish();
    await screen.type('new-question-text', '¿Tintorería?');
    await publish();
    await screen.press({ testID: 'new-question-category-nueva' });
    await publish();
    mockCreate.mockResolvedValue('q9');
    await publish();
    expect(mockCreate.mock.calls.map((call: any[]) => call[3])).toEqual(['id1', 'id1', 'id2', 'id3', 'id3']);
  });

  it('una categoría que ya no está activa no cuenta como elegida', async () => {
    mockParams = { text: '¿Lavandería?', category: 'vieja' };
    const screen = await render(<NewQuestionScreen />);
    await screen.press({ testID: 'new-question-submit' });
    expect(screen.text()).toContain('Elige una categoría para publicar.');
  });
});
