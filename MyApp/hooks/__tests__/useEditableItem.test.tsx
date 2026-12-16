import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockGet: any = jest.fn();
jest.mock('../../services/adminService', () => ({ getEditableItem: (...a: any[]) => mockGet(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useEditableItem } from '../useEditableItem';

function mount(category: string, id: string) {
  const ref: { current: ReturnType<typeof useEditableItem> | null } = { current: null };
  function Harness() {
    ref.current = useEditableItem(category, id);
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

describe('useEditableItem', () => {
  beforeEach(() => mockGet.mockReset());

  it('pasa de loading a datos', async () => {
    mockGet.mockResolvedValue({ name: 'Ana', areas: ['Salud'] });
    const { ref, done } = mount('mentors', 'm1');
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(mockGet).toHaveBeenCalledWith('mentors', 'm1');
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.item).toEqual({ name: 'Ana', areas: ['Salud'] });
  });

  it('expone el error en es-MX y reload se recupera', async () => {
    mockGet.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount('users', 'u1');
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar el elemento.');

    mockGet.mockResolvedValue({ name: 'Luis', areas: [] });
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.item?.name).toBe('Luis');
  });

  it('no carga categorías que no se editan', async () => {
    const { ref, done } = mount('posts', 'p1');
    await done;
    expect(mockGet).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.item).toBeNull();
  });
});
