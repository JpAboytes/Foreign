import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockQuestion: any = jest.fn();
const mockAnswers: any = jest.fn();
const mockBlocked: any = jest.fn();

jest.mock('../../services/forumService', () => ({
  getQuestionDetail: (...a: any[]) => mockQuestion(...a),
  getAnswers: (...a: any[]) => mockAnswers(...a),
}));
jest.mock('../../services/moderationService', () => ({ getBlockedIds: (...a: any[]) => mockBlocked(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useQuestionDetail } from '../useQuestionDetail';

function mount() {
  const ref: { current: ReturnType<typeof useQuestionDetail> | null } = { current: null };
  function Harness() {
    ref.current = useQuestionDetail('q1', 'u1');
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

describe('useQuestionDetail', () => {
  beforeEach(() => {
    mockQuestion.mockReset();
    mockAnswers.mockReset();
    mockBlocked.mockReset().mockResolvedValue([]);
  });

  it('pasa de loading a datos', async () => {
    mockQuestion.mockResolvedValue({ id: 'q1', title: 'Hola' });
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    await act(async () => {
      await ref.current!.loadAnswers();
    });
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.question).toEqual({ id: 'q1', title: 'Hola' });
  });

  it('carga las respuestas y pasa los bloqueados', async () => {
    mockBlocked.mockResolvedValue(['b1']);
    mockQuestion.mockResolvedValue({ id: 'q1' });
    mockAnswers.mockResolvedValue([{ id: 'a1' }]);
    const { ref, done } = mount();
    await done;
    await act(async () => {
      await ref.current!.loadAnswers();
    });
    expect(mockAnswers).toHaveBeenLastCalledWith('q1', 'u1', ['b1']);
    expect(ref.current!.answers).toHaveLength(1);
    expect(ref.current!.answersLoading).toBe(false);
    expect(ref.current!.answersError).toBeNull();
  });

  it('expone el error de la pregunta en es-MX y reload lo limpia al recuperarse', async () => {
    mockQuestion.mockRejectedValueOnce(new Error('boom'));
    mockAnswers.mockResolvedValue([]);
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar la pregunta.');

    mockQuestion.mockResolvedValue({ id: 'q1' });
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.question).toEqual({ id: 'q1' });
  });

  it('expone el error de las respuestas y reloadAnswers lo reintenta', async () => {
    mockQuestion.mockResolvedValue({ id: 'q1' });
    mockAnswers.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    await act(async () => {
      await ref.current!.loadAnswers();
    });
    expect(ref.current!.answersError).toBe('No pudimos cargar las respuestas.');
    expect(ref.current!.answersLoading).toBe(false);

    mockAnswers.mockResolvedValue([{ id: 'a1' }]);
    await act(async () => {
      ref.current!.reloadAnswers();
    });
    expect(ref.current!.answersError).toBeNull();
    expect(ref.current!.answers).toHaveLength(1);
  });
});
