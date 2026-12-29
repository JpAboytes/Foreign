import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFocusAll = new Set<() => void>();
const mockFocused = { current: true };
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGetPost: any = jest.fn();
const mockBlocked: any = jest.fn();
const mockComments: any = jest.fn();
const mockAdd: any = jest.fn();
const mockDelete: any = jest.fn();
const mockUser: any = { user: { id: 'yo' }, userProfile: { uid: 'yo', name: 'Sofía' } };

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: any) => {
    mockFocusAll.add(cb);
    require('react').useEffect(cb, [cb]);
  },
  useNavigation: () => ({ isFocused: () => mockFocused.current }),
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'p1', reply: '1' }),
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockIds}` }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('../feed/SwipeArea', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/postService', () => ({
  getPostById: (...a: any[]) => mockGetPost(...a),
  deletePost: (...a: any[]) => mockDelete(...a),
}));
jest.mock('../../services/commentService', () => ({
  getPostComments: (...a: any[]) => mockComments(...a),
  addComment: (...a: any[]) => mockAdd(...a),
}));
jest.mock('../../services/moderationService', () => ({
  getBlockedIds: () => mockBlocked(),
  blockUser: jest.fn(async () => undefined),
  REPORT_REASONS: ['Spam'],
}));

import { Alert } from '../../utils/alerts';
import PostScreen from '../../app/extra/post';
import PostcardStack from '../feed/PostcardStack';
import SwipeArea from '../feed/SwipeArea';

const post = (id: string, userId = 'ana'): any => ({
  id, userId, image: 'http://x/i.jpg', caption: `texto ${id}`, createdAt: '2026-12-23T18:00:00Z',
  user: { id: userId, name: 'Ana López', originState: 'Durango', university: 'CETYS' },
});

let tree: TestRenderer.ReactTestRenderer;
const text = () => JSON.stringify(tree.toJSON());
const button = (label: string) =>
  tree.root.findAllByProps({ accessibilityLabel: label, accessibilityRole: 'button' })[0];
const press = (label: string) => act(async () => { button(label).props.onPress(); });
const field = () => tree.root.findAllByProps({ testID: 'post-reply-input' })[0];

beforeEach(() => {
  jest.clearAllMocks();
  mockIds = 0;
  mockFocusAll.clear();
  mockFocused.current = true;
  mockGetPost.mockReset().mockResolvedValue(post('p1'));
  mockBlocked.mockReset().mockResolvedValue([]);
  mockComments.mockReset().mockResolvedValue([]);
  mockAdd.mockReset().mockResolvedValue('c9');
  mockDelete.mockReset().mockResolvedValue(undefined);
});

describe('PostcardStack', () => {
  const onOpen = jest.fn();
  const mount = (posts: any[]) =>
    act(() => { tree = TestRenderer.create(<PostcardStack posts={posts} currentUserId="yo" onOpen={onOpen} />); });

  it('pasa a la siguiente con el botón o deslizando, y se detiene en la última', async () => {
    mount([post('a'), post('b')]);
    expect(text()).toContain('texto a');
    expect(text()).toContain('1 de 2');
    await press('Siguiente postal');
    expect(text()).toContain('texto b');
    expect(button('Siguiente postal').props.disabled).toBe(true);
    act(() => { tree.root.findByType(SwipeArea).props.onPrevious!(); });
    expect(text()).toContain('texto a');
  });

  it('una sola postal no lleva controles y Contestar la abre para escribir', async () => {
    mount([post('a')]);
    expect(text()).not.toContain('1 de 1');
    await press('Contestar la postal de Ana López');
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), true);
  });

  it('no truena si al actualizar quedan menos postales', async () => {
    mount([post('a'), post('b')]);
    await press('Siguiente postal');
    act(() => { tree.update(<PostcardStack posts={[post('a')]} currentUserId="yo" onOpen={onOpen} />); });
    expect(text()).toContain('texto a');
  });
});

describe('Postal abierta', () => {
  const mount = () => act(async () => { tree = TestRenderer.create(<PostScreen />); });

  it('avisa que la respuesta es pública y la agrega al mandarla', async () => {
    await mount();
    expect(text()).toContain('Tu respuesta la ven todos');
    expect(text()).toContain('Sé quien conteste primero');
    await act(async () => { field().props.onChangeText(' ¡Qué bonito! '); });
    await press('Enviar respuesta');
    expect(mockAdd).toHaveBeenCalledWith('p1', expect.objectContaining({ text: '¡Qué bonito!' }), 'id1');
    expect(text()).toContain('¡Qué bonito!');
    expect(field().props.value).toBe('');
  });

  it('si no se pudo mandar, regresa el texto al campo', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockAdd.mockRejectedValue(new Error('sin red'));
    await mount();
    await act(async () => { field().props.onChangeText('hola'); });
    await press('Enviar respuesta');
    expect(field().props.value).toBe('hola');
  });

  it('reintentar igual reusa el id; si cambia el texto o ya se envió, usa otro', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockAdd.mockRejectedValueOnce(new Error('sin red')).mockRejectedValueOnce(new Error('sin red'));
    await mount();
    const write = (value: string) => act(async () => { field().props.onChangeText(value); });
    await write('hola');
    await press('Enviar respuesta');
    await press('Enviar respuesta');
    await press('Enviar respuesta');
    await write('hola');
    await press('Enviar respuesta');
    mockAdd.mockRejectedValueOnce(new Error('sin red'));
    await write('adiós');
    await press('Enviar respuesta');
    await write('adiós a todos');
    await press('Enviar respuesta');
    expect(mockAdd.mock.calls.map((call: any[]) => call[2])).toEqual(['id1', 'id1', 'id1', 'id2', 'id3', 'id4']);
  });

  const refocus = () => act(async () => { mockFocusAll.forEach((onFocus) => onFocus()); });
  const comment = (id: string, userId: string): any => ({
    id, text: `respuesta ${id}`, created_at: '2026-12-23T19:00:00Z', user: { id: userId, name: 'Beto' },
  });
  const later = () => {
    let resolve!: (value: any) => void;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  it('si al volver no se pueden actualizar, las respuestas se quedan y se puede reintentar', async () => {
    mockComments.mockResolvedValue([comment('c1', 'beto')]);
    await mount();
    mockComments.mockRejectedValueOnce(new Error('sin red'));
    await refocus();
    expect(text()).toContain('respuesta c1');
    expect(text()).toContain('No pudimos actualizar las respuestas.');
    mockComments.mockResolvedValue([comment('c1', 'beto'), comment('c2', 'beto')]);
    await act(async () => {
      tree.root.findAllByProps({ accessibilityLabel: 'No pudimos actualizar las respuestas. Reintentar' })[0].props.onPress();
    });
    expect(text()).toContain('respuesta c2');
    expect(text()).not.toContain('No pudimos actualizar');
  });

  it('si no carga ninguna respuesta, muestra el error', async () => {
    mockComments.mockRejectedValue(new Error('sin red'));
    await mount();
    expect(text()).toContain('No pudimos cargar las respuestas.');
  });

  it('una lectura que empezó antes de mandar no borra la respuesta nueva', async () => {
    mockComments.mockResolvedValue([comment('c1', 'beto')]);
    await mount();
    const old = later();
    mockComments.mockReturnValueOnce(old.promise);
    await refocus();
    mockComments.mockResolvedValue([comment('c1', 'beto'), comment('c9', 'yo')]);
    await act(async () => { field().props.onChangeText('respuesta c9'); });
    await press('Enviar respuesta');
    await act(async () => { old.resolve([comment('c1', 'beto')]); });
    expect(text()).toContain('respuesta c9');
  });

  it('si al reintentar la respuesta ya llegó con una recarga, no se repite', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockAdd.mockRejectedValueOnce(new Error('sin red')).mockResolvedValue('id1');
    await mount();
    await act(async () => { field().props.onChangeText('llegó'); });
    await press('Enviar respuesta');
    mockComments.mockResolvedValue([comment('id1', 'yo')]);
    await refocus();
    await press('Enviar respuesta');
    expect(mockAdd.mock.calls.map((call: any[]) => call[2])).toEqual(['id1', 'id1']);
    expect(text().split('respuesta id1')).toHaveLength(2);
    expect(text()).not.toContain('llegó');
  });

  it('si falla el envío, no pierde lo que se escribió mientras tanto', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let fail!: (e: Error) => void;
    mockAdd.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    await mount();
    await act(async () => { field().props.onChangeText('primera'); });
    await press('Enviar respuesta');
    await act(async () => { field().props.onChangeText('segunda'); });
    await act(async () => { fail(new Error('sin red')); });
    expect(field().props.value).toBe('primera\nsegunda');
  });

  it.each([
    ['borrada', () => mockGetPost.mockResolvedValue(null)],
    ['de alguien bloqueado', () => mockBlocked.mockResolvedValue(['ana'])],
  ])('una postal %s ya no está disponible', async (_caso, prepare) => {
    prepare();
    await mount();
    expect(text()).toContain('ya no está disponible');
    expect(text()).not.toContain('texto p1');
  });

  it('en la propia solo se puede borrar, y pide confirmar', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockGetPost.mockResolvedValue(post('p1', 'yo'));
    await mount();
    expect(button('Opciones de la postal')).toBeUndefined();
    await press('Borrar postal');
    expect(mockDelete).not.toHaveBeenCalled();
    await act(async () => { (alert.mock.calls[0][2] as any)[1].onPress(); });
    expect(mockDelete).toHaveBeenCalledWith('p1');
    expect(mockBack).toHaveBeenCalled();
  });

  it('al volver del perfil donde bloqueó al autor, la postal ya no se ve', async () => {
    await mount();
    expect(text()).toContain('texto p1');
    mockBlocked.mockResolvedValue(['ana']);
    await act(async () => { mockFocusAll.forEach((onFocus) => onFocus()); });
    expect(text()).not.toContain('texto p1');
  });

  it('si salió mientras se borraba, no cierra otra pantalla', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockGetPost.mockResolvedValue(post('p1', 'yo'));
    await mount();
    await press('Borrar postal');
    mockFocused.current = false;
    await act(async () => { (alert.mock.calls[0][2] as any)[1].onPress(); });
    expect(mockDelete).toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('en la ajena se puede reportar y bloquear; al bloquear regresa', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await mount();
    await press('Opciones de la postal');
    const options = alert.mock.calls[0][2] as any;
    expect(options.map((o: any) => o.text)).toEqual(['Reportar', 'Bloquear usuario', 'Cancelar']);
    options[1].onPress();
    await act(async () => { await (alert.mock.calls[1][2] as any)[1].onPress(); });
    expect(mockBack).toHaveBeenCalled();
  });
});
