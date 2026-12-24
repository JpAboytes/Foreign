import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockPush = jest.fn();
const mockStore = new Map<string, string>();
const mockUser: { current: any } = { current: { user: null, userProfile: null } };

const mockRouter = { push: mockPush };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser.current }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockStore.set(k, v); },
  },
}));

import { useCompleteProfilePrompt } from '../useCompleteProfilePrompt';

const Harness = () => { useCompleteProfilePrompt(); return null; };
const session = (profile: any, id = 'u1') => ({ user: { id }, userProfile: profile && { uid: id, ...profile } });
const open = async (value: any) => {
  mockUser.current = value;
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(<Harness />); });
  return tree;
};

beforeEach(() => {
  mockPush.mockReset();
  mockStore.clear();
});

describe('useCompleteProfilePrompt', () => {
  it('sin campus se ofrece una sola vez, aunque se reabra la app', async () => {
    const tree = await open(session({ name: 'Ana' }));
    expect(mockPush).toHaveBeenCalledWith('/extra/completeProfile');
    mockUser.current = session({ name: 'Ana' });
    await act(async () => { tree.update(<Harness />); });
    await open(session({ name: 'Ana' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('espera a que cargue el perfil', async () => {
    const tree = await open(session(null));
    expect(mockPush).not.toHaveBeenCalled();
    mockUser.current = session({ name: '' });
    await act(async () => { tree.update(<Harness />); });
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('no se ofrece con campus ni a un admin', async () => {
    await open(session({ campusId: 'c1' }));
    await open(session({ isAdmin: true }));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('otra cuenta en el mismo teléfono también la ve', async () => {
    await open(session({}));
    await open(session({}, 'u2'));
    expect(mockPush).toHaveBeenCalledTimes(2);
  });
});
