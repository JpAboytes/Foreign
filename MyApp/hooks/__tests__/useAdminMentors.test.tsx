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

  it('refreshSilently trae al mentor nuevo sin quitar la lista, y si falla deja la anterior', async () => {
    mockList.mockResolvedValue(mentors);
    const { ref, done } = mount();
    await done;

    mockList.mockResolvedValue([...mentors, { id: 'm2', name: 'Beto', areas: [] }]);
    let refresh!: Promise<void>;
    act(() => {
      refresh = ref.current!.refreshSilently();
    });
    expect(ref.current!.loading).toBe(false);
    await act(async () => refresh);
    expect(ref.current!.mentors).toHaveLength(2);

    mockList.mockRejectedValue(new Error('sin red'));
    await act(async () => ref.current!.refreshSilently());
    expect(ref.current!.mentors).toHaveLength(2);
    expect(ref.current!.error).toBeNull();
  });
});
