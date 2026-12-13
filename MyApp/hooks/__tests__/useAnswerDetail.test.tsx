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
});
