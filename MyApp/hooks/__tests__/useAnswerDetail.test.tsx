import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockAnswer: any = jest.fn();
const mockComments: any = jest.fn();
const mockBlocked: any = jest.fn();

jest.mock('../../services/forumService', () => ({
  getAnswer: (...a: any[]) => mockAnswer(...a),
  getAnswerComments: (...a: any[]) => mockComments(...a),
}));
jest.mock('../../services/moderationService', () => ({ getBlockedIds: (...a: any[]) => mockBlocked(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useAnswerDetail } from '../useAnswerDetail';

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function mount() {
  const ref: { current: ReturnType<typeof useAnswerDetail> | null } = { current: null };
  function Harness() {
    ref.current = useAnswerDetail('a1', 'u1');
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

describe('useAnswerDetail', () => {
  beforeEach(() => {
    mockAnswer.mockReset();
    mockComments.mockReset();
    mockBlocked.mockReset().mockResolvedValue([]);
  });

  it('pasa de loading a datos y respeta likedByMe', async () => {
    mockAnswer.mockResolvedValue({ id: 'a1', likedByMe: true });
    mockComments.mockResolvedValue([{ id: 'c1' }]);
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    expect(ref.current!.commentsLoading).toBe(true);
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.answer).toEqual({ id: 'a1', likedByMe: true });
    expect(ref.current!.isLiked).toBe(true);
    expect(ref.current!.comments).toHaveLength(1);
    expect(ref.current!.commentsLoading).toBe(false);
  });

  it('expone el error de la respuesta en es-MX y reload lo limpia', async () => {
    mockAnswer.mockRejectedValueOnce(new Error('boom'));
    mockComments.mockResolvedValue([]);
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar la respuesta.');

    mockAnswer.mockResolvedValue({ id: 'a1' });
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.answer).toEqual({ id: 'a1' });
  });

  it('expone el error de los comentarios y reloadComments lo reintenta', async () => {
    mockAnswer.mockResolvedValue({ id: 'a1' });
    mockComments.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.commentsError).toBe('No pudimos cargar los comentarios.');
    expect(ref.current!.commentsLoading).toBe(false);

    mockComments.mockResolvedValue([{ id: 'c1' }]);
    await act(async () => {
      ref.current!.reloadComments();
    });
    expect(ref.current!.commentsError).toBeNull();
    expect(ref.current!.comments).toHaveLength(1);
  });

  it('una lectura vieja no quita lo recién enviado ni cambia la lista por un error', async () => {
    mockAnswer.mockResolvedValue({ id: 'x' });
    mockComments.mockResolvedValue([]);
    const { ref, done } = mount();
    await done;

    const slow = [deferred(), deferred()];
    mockComments
      .mockReturnValueOnce(slow[0].promise)
      .mockReturnValueOnce(slow[1].promise)
      .mockResolvedValueOnce([{ id: 'nuevo' }]);
    await act(async () => {
      void ref.current!.loadComments();
      ref.current!.refresh();
    });
    await act(async () => {
      await ref.current!.loadComments();
    });
    expect(ref.current!.comments).toEqual([{ id: 'nuevo' }]);
    expect(ref.current!.refreshing).toBe(false);

    await act(async () => {
      slow[0].resolve([]);
      slow[1].reject(new Error('sin red'));
    });
    expect(ref.current!.comments).toEqual([{ id: 'nuevo' }]);
    expect(ref.current!.commentsError).toBeNull();
  });

  it('sin la lista de bloqueados no muestra nada sin filtrar: avisa y deja reintentar', async () => {
    mockAnswer.mockResolvedValue({ id: 'x' });
    mockComments.mockResolvedValue([{ id: 'v1', user: { id: 'b1' } }]);
    mockBlocked.mockRejectedValue(new Error('sin red'));
    const { ref, done } = mount();
    await done;
    await act(async () => {
      await ref.current!.loadComments();
    });
    expect(ref.current!.comments).toEqual([]);
    expect(ref.current!.commentsError).toBe('No pudimos cargar los comentarios.');

    mockBlocked.mockResolvedValue(['b1']);
    mockComments.mockResolvedValue([]);
    await act(async () => {
      ref.current!.reloadComments();
    });
    expect(ref.current!.commentsError).toBeNull();
    expect(mockComments).toHaveBeenLastCalledWith('a1', ['b1']);
  });

  it('al bloquear quita lo de esa persona aunque la lista no se pueda volver a leer', async () => {
    mockAnswer.mockResolvedValue({ id: 'x' });
    mockComments.mockResolvedValueOnce([{ id: 'v1', user: { id: 'b1' } }, { id: 'v2', user: { id: 'u2' } }]);
    const { ref, done } = mount();
    await done;
    expect(ref.current!.comments).toHaveLength(2);

    mockComments.mockRejectedValue(new Error('sin red'));
    await act(async () => {
      ref.current!.hideAuthor('b1');
    });
    expect(ref.current!.comments).toEqual([{ id: 'v2', user: { id: 'u2' } }]);
  });
});
