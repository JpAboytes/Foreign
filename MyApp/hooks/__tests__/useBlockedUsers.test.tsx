import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockList: any = jest.fn();
const mockUnblock: any = jest.fn();
jest.mock('../../services/moderationService', () => ({
  listBlockedUsers: (...a: any[]) => mockList(...a),
  unblockUser: (...a: any[]) => mockUnblock(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useBlockedUsers } from '../useBlockedUsers';

function mount(userId: string | null = 'u1') {
  const ref: { current: ReturnType<typeof useBlockedUsers> | null } = { current: null };
  function Harness() {
    ref.current = useBlockedUsers(userId);
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  return ref;
}

const blocked = [{ id: 'b1', name: 'Ana' }, { id: 'b2', name: 'Luis' }];

describe('useBlockedUsers', () => {
  beforeEach(() => {
    mockList.mockReset();
    mockUnblock.mockReset();
  });

  it('pasa de loading a datos al hacer refresh', async () => {
    mockList.mockResolvedValue(blocked);
    const ref = mount();
    expect(ref.current!.loading).toBe(true);
    await act(async () => {
      await ref.current!.refresh();
    });
    expect(mockList).toHaveBeenCalledWith('u1');
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.blocked).toHaveLength(2);
  });

  it('expone el error en es-MX y reload se recupera', async () => {
    mockList.mockRejectedValueOnce(new Error('boom'));
    const ref = mount();
    await act(async () => {
      await ref.current!.refresh();
    });
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar tus usuarios bloqueados.');

    mockList.mockResolvedValue(blocked);
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.blocked).toHaveLength(2);
  });

  it('unblock quita al usuario de la lista', async () => {
    mockList.mockResolvedValue(blocked);
    mockUnblock.mockResolvedValue(undefined);
    const ref = mount();
    await act(async () => {
      await ref.current!.refresh();
    });
    await act(async () => {
      await ref.current!.unblock('b1');
    });
    expect(mockUnblock).toHaveBeenCalledWith('u1', 'b1');
    expect(ref.current!.blocked.map((b: any) => b.id)).toEqual(['b2']);
  });

  it('sin sesión deja de cargar sin consultar', async () => {
    const ref = mount(null);
    await act(async () => {
      await ref.current!.refresh();
    });
    expect(mockList).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
  });

  it('si falla al volver a la pantalla, conserva la lista', async () => {
    mockList.mockResolvedValueOnce(blocked);
    const ref = mount();
    await act(async () => { await ref.current!.refresh(); });
    mockList.mockRejectedValueOnce(new Error('red'));
    await act(async () => { await ref.current!.refresh(); });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.blocked).toHaveLength(2);
  });

  it('una lectura anterior al desbloqueo no regresa a esa persona', async () => {
    mockList.mockResolvedValueOnce(blocked);
    mockUnblock.mockResolvedValue(undefined);
    const ref = mount();
    await act(async () => { await ref.current!.refresh(); });

    let resolve!: (list: any) => void;
    mockList.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    let reading!: Promise<void>;
    act(() => { reading = ref.current!.refresh(); });
    await act(async () => { await ref.current!.unblock('b1'); });
    await act(async () => { resolve(blocked); await reading; });
    expect(ref.current!.blocked.map((b: any) => b.id)).toEqual(['b2']);
    expect(ref.current!.loading).toBe(false);
  });
});
