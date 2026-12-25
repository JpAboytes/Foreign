import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockSearch: any = jest.fn();
const mockTrack: any = jest.fn();
let mockBlocked: string[] = [];

jest.mock('../../services/forumService', () => ({
  searchQuestions: (...a: any[]) => mockSearch(...a),
  getQuestionDetail: () => Promise.resolve({ answerCount: 7 }),
}));
jest.mock('../../services/analyticsService', () => ({ track: (...a: any[]) => mockTrack(...a) }));
jest.mock('../../services/moderationService', () => ({
  excludeBlocked: (items: any[], ids: string[], authorOf: (item: any) => string) =>
    items.filter((item) => !ids.includes(authorOf(item))),
}));
jest.mock('../useBlockedIds', () => ({
  useBlockedIds: () => ({ blockedIds: mockBlocked, addBlocked: jest.fn(), ready: true }),
}));

import { useForumQuestions } from '../useForumQuestions';

type Result = ReturnType<typeof useForumQuestions>;
const question = (id: string, uid = 'u2') => ({ id, title: id, category: 'salud', timestamp: 't', user: { id: uid, name: uid, photo: '' } });
const page = (ids: string[], next: any = null) => ({ questions: ids.map((id) => question(id)), next });
const cursor = { rank: 0, createdAt: 't', id: 'x' };

let current: Result;
let renderer: TestRenderer.ReactTestRenderer;
function Harness({ category, search }: { category: string | null; search: string }) {
  current = useForumQuestions('yo', category, search);
  return null;
}
const show = (search = '', category: string | null = null) =>
  act(async () => {
    const element = <Harness category={category} search={search} />;
    if (renderer) renderer.update(element);
    else renderer = TestRenderer.create(element);
  });
const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
const ids = () => current.questions.map((q) => q.id);

describe('useForumQuestions', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockSearch.mockReset().mockResolvedValue(page(['q1']));
    mockTrack.mockReset();
    mockBlocked = [];
    renderer = undefined as any;
  });
  afterEach(() => {
    act(() => renderer.unmount());
    jest.useRealTimers();
  });

  it('expone el error en es-MX y reload lo limpia al recuperarse', async () => {
    mockSearch.mockRejectedValueOnce(new Error('boom'));
    await show();
    expect(current).toMatchObject({ loading: false, shown: null, error: 'No pudimos cargar las preguntas.' });
    await act(async () => current.reload());
    expect(current.error).toBeNull();
    expect(ids()).toEqual(['q1']);
  });

  it('busca desde dos letras y después de una pausa; al borrar regresa de inmediato', async () => {
    await show();
    await show('r');
    await wait(1000);
    expect(mockSearch).toHaveBeenCalledTimes(1);

    await show('re');
    await wait(200);
    await show('ren');
    await wait(200);
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(current.stale).toBe(true);
    expect(ids()).toEqual(['q1']);
    await wait(100);
    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(mockSearch).toHaveBeenLastCalledWith({ query: 'ren', category: null });
    expect(current.stale).toBe(false);

    await show('');
    expect(mockSearch).toHaveBeenLastCalledWith({ query: '', category: null });
  });

  it('una respuesta vieja no reemplaza a la nueva', async () => {
    let resolveOld: (value: any) => void = () => {};
    mockSearch.mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }));
    await show();
    mockSearch.mockResolvedValue(page(['nueva']));
    await show('', 'salud');
    await act(async () => resolveOld(page(['vieja'])));
    expect(ids()).toEqual(['nueva']);
    expect(current.loading).toBe(false);
  });

  it('si falla otra categoría no deja las preguntas de la anterior, pero al actualizar sí las conserva', async () => {
    await show();
    mockSearch.mockRejectedValueOnce(new Error('x'));
    await act(async () => current.refresh());
    expect(ids()).toEqual(['q1']);
    expect(current.refreshing).toBe(false);

    mockSearch.mockRejectedValueOnce(new Error('x'));
    await show('', 'salud');
    expect(ids()).toEqual([]);
    expect(current.shown).toBeNull();
  });

  it('carga más desde el cursor, una petición a la vez, y se puede reintentar', async () => {
    mockSearch.mockResolvedValueOnce(page(['q1'], cursor));
    await show('', 'salud');
    mockSearch.mockRejectedValueOnce(new Error('x'));
    await act(async () => { void current.loadMore(); void current.loadMore(); });
    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(current.moreError).toBe(true);
    expect(ids()).toEqual(['q1']);

    mockSearch.mockResolvedValueOnce(page(['q2']));
    await act(async () => current.loadMore());
    expect(mockSearch).toHaveBeenLastCalledWith({ query: '', category: 'salud', after: cursor });
    expect(ids()).toEqual(['q1', 'q2']);
    expect(current).toMatchObject({ hasMore: false, moreError: false, loadingMore: false });
  });

  it('descarta la página siguiente si mientras tanto cambió la categoría', async () => {
    mockSearch.mockResolvedValueOnce(page(['q1'], cursor));
    await show();
    let resolveMore: (value: any) => void = () => {};
    mockSearch.mockReturnValueOnce(new Promise((resolve) => { resolveMore = resolve; }));
    await act(async () => { void current.loadMore(); });
    expect(current.loadingMore).toBe(true);
    mockSearch.mockResolvedValueOnce(page(['otra']));
    await show('', 'salud');
    await act(async () => resolveMore(page(['q2'])));
    expect(ids()).toEqual(['otra']);
    expect(current.loadingMore).toBe(false);
  });

  it('al bloquear a alguien oculta sus preguntas y vuelve a pedir la lista', async () => {
    await show();
    mockSearch.mockReturnValueOnce(new Promise(() => {}));
    mockBlocked = ['u2'];
    await show();
    expect(ids()).toEqual([]);
    expect(mockSearch).toHaveBeenCalledTimes(2);
  });

  it('mide la búsqueda sin el texto buscado, y abrir un resultado una sola vez', async () => {
    await show();
    act(() => current.trackOpen());
    await show('mi secreto', 'salud');
    await wait(300);
    expect(mockTrack).not.toHaveBeenCalled();
    act(() => { current.trackOpen(); current.trackOpen(); });
    await wait(5000);
    await act(async () => current.refresh());
    act(() => current.trackOpen());
    await wait(5000);
    expect(mockTrack.mock.calls).toEqual([
      ['forum_search', { category: 'salud', results: 1, more: false }],
      ['forum_search_open', { category: 'salud' }],
    ]);
    expect(JSON.stringify(mockTrack.mock.calls)).not.toContain('secreto');
  });

  it('actualiza las respuestas de una pregunta sin recargar la lista', async () => {
    await show();
    await act(async () => current.syncAnswers('q1'));
    expect(current.questions[0].answerCount).toBe(7);
    expect(mockSearch).toHaveBeenCalledTimes(1);
  });

  it('ir a otra categoría y regresar antes de que cargue no pierde la búsqueda', async () => {
    await show('renta');
    mockSearch.mockReturnValueOnce(new Promise(() => {}));
    await show('renta', 'salud');
    await show('renta');
    act(() => current.trackOpen());
    expect(mockTrack.mock.calls.map(([name]: any[]) => name)).toEqual(['forum_search', 'forum_search_open']);
  });

  it('no cuenta las búsquedas a medio escribir', async () => {
    await show('ren');
    await wait(300);
    await wait(1000);
    await show('renta');
    await wait(300);
    await wait(1500);
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });
});
