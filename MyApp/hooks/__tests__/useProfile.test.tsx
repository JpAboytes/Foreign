import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';

const mockProfile: any = jest.fn();
const mockPosts: any = jest.fn();
const mockStatus: any = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]) }));
jest.mock('../../services/profileService', () => ({
  getUserProfileById: (...a: any[]) => mockProfile(...a),
  getUserPosts: (...a: any[]) => mockPosts(...a),
  checkFriendshipStatus: (...a: any[]) => mockStatus(...a),
  updateUserProfile: jest.fn(),
  updateProfilePhoto: jest.fn(),
  sendFriendRequest: jest.fn(),
  acceptFriendRequest: jest.fn(),
  rejectFriendRequest: jest.fn(),
  removeFriend: jest.fn(),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useProfile } from '../useProfile';

function mount(options?: { alertOnError?: boolean }) {
  const ref: { current: ReturnType<typeof useProfile> | null } = { current: null };
  function Harness() {
    ref.current = useProfile('f1', 'u1', options);
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

describe('useProfile: carga, error y reintento', () => {
  let alertSpy: any;
  beforeEach(() => {
    mockProfile.mockReset();
    mockPosts.mockReset().mockResolvedValue([]);
    mockStatus.mockReset().mockResolvedValue({ isFriend: false, isPending: false, isRequested: false });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('pasa de loading a datos', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    mockPosts.mockResolvedValue([{ id: 'p1' }]);
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.profile).toEqual({ name: 'Ana' });
    expect(ref.current!.posts).toHaveLength(1);
  });

  it('con alertOnError false expone el error sin alerta y reload se recupera', async () => {
    mockProfile.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount({ alertOnError: false });
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar el perfil.');
    expect(alertSpy).not.toHaveBeenCalled();

    mockProfile.mockResolvedValue({ name: 'Ana' });
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.profile).toEqual({ name: 'Ana' });
  });

  it('por defecto conserva la alerta existente', async () => {
    mockProfile.mockRejectedValueOnce(new Error('boom'));
    const { done } = mount();
    await done;
    expect(alertSpy).toHaveBeenCalledWith('Error', 'No se pudo cargar el perfil del usuario');
  });
});
