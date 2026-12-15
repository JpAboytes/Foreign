import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockList: any = jest.fn();
jest.mock('../../services/adminService', () => ({ listAdminItems: (...a: any[]) => mockList(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useAdminMentors } from '../useAdminMentors';

function mount() {
  const ref: { current: ReturnType<typeof useAdminMentors> | null } = { current: null };
  function Harness() {
    ref.current = useAdminMentors();
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

const mentors = [{ id: 'm1', name: 'Ana', areas: ['Salud'] }];

describe('useAdminMentors', () => {
  beforeEach(() => mockList.mockReset());

  it('pasa de loading a datos', async () => {
    mockList.mockResolvedValue(mentors);
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(mockList).toHaveBeenCalledWith('mentors');
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.mentors).toHaveLength(1);
  });

  it('expone el error en es-MX y reload se recupera', async () => {
    mockList.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar los mentores.');

    mockList.mockResolvedValue(mentors);
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.mentors).toHaveLength(1);
  });
});
