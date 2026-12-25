import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockUser: any = jest.fn();
const mockOverview: any = jest.fn();
jest.mock('../../services/auth', () => ({ getCurrentUser: (...a: any[]) => mockUser(...a) }));
jest.mock('../../services/profileService', () => ({
  getFriendSearchOverview: (...a: any[]) => mockOverview(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useFriendSearch } from '../useFriendSearch';

function mount() {
  const ref: { current: ReturnType<typeof useFriendSearch> | null } = { current: null };
  function Harness() {
    ref.current = useFriendSearch();
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

const overview = { users: [{ id: 'u2', name: 'Ana' }], friends: ['u3'], pendingRequests: ['u4'], sentRequests: ['u5'] };

describe('useFriendSearch', () => {
  beforeEach(() => {
    mockUser.mockReset().mockResolvedValue({ id: 'u1' });
    mockOverview.mockReset();
  });

  it('pasa de loading a datos', async () => {
    mockOverview.mockResolvedValue(overview);
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(mockOverview).toHaveBeenCalledWith('u1');
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.users).toHaveLength(1);
    expect(ref.current!.friends).toEqual(['u3']);
    expect(ref.current!.pendingRequests).toEqual(['u4']);
    expect(ref.current!.sentRequests).toEqual(['u5']);
  });

  it('expone el error en es-MX y reload lo limpia al recuperarse', async () => {
    mockOverview.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar los usuarios.');

    mockOverview.mockResolvedValue(overview);
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.users).toHaveLength(1);
  });

  it('error al obtener la sesión', async () => {
    mockUser.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar los usuarios.');
  });

  it('sin sesión deja de cargar sin consultar usuarios', async () => {
    mockUser.mockResolvedValue(null);
    const { ref, done } = mount();
    await done;
    expect(mockOverview).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
  });
});
