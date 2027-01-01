import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockProfile: any = jest.fn();
const mockPosts: any = jest.fn();
const mockStatus: any = jest.fn();
const mockPlaces: any = jest.fn();
const mockFriendIds: any = jest.fn();
const mockSendRequest: any = jest.fn();
const mockAcceptRequest: any = jest.fn();
const mockUpdate: any = jest.fn();
jest.mock('../../services/mapService', () => ({ getLocationsByUser: (...a: any[]) => mockPlaces(...a) }));
jest.mock('expo-router', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]) }));
jest.mock('../../services/profileService', () => ({
  getUserProfileById: (...a: any[]) => mockProfile(...a),
  getUserPosts: (...a: any[]) => mockPosts(...a),
  checkFriendshipStatus: (...a: any[]) => mockStatus(...a),
  updateUserProfile: (...a: any[]) => mockUpdate(...a),
  updateProfilePhoto: jest.fn(),
  sendFriendRequest: (...a: any[]) => mockSendRequest(...a),
  acceptFriendRequest: (...a: any[]) => mockAcceptRequest(...a),
  FriendRequestGoneError: class extends Error {},
  rejectFriendRequest: jest.fn(),
  removeFriend: jest.fn(),
  getFriendIds: (...a: any[]) => mockFriendIds(...a),
}));
jest.mock('../../services/universityService', () => ({
  getUniversityBadge: async () => null,
  getMyVerification: async () => ({ status: 'none' }),
  getMyUniversityRequest: async () => null,
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useProfile } from '../useProfile';
import { FriendRequestGoneError } from '../../services/profileService';

function mount(userId = 'f1') {
  const ref: { current: ReturnType<typeof useProfile> | null } = { current: null };
  function Harness() {
    ref.current = useProfile(userId, 'u1');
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
    mockUpdate.mockReset().mockResolvedValue(undefined);
    mockSendRequest.mockReset().mockResolvedValue(undefined);
    mockPosts.mockReset().mockResolvedValue([]);
    mockPlaces.mockReset().mockResolvedValue([]);
    mockFriendIds.mockReset().mockResolvedValue(['a', 'b']);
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

  it('expone el error sin alerta y reload se recupera', async () => {
    mockProfile.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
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

  it('avisa si falla al jalar para actualizar y conserva lo que ya se veía', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    const { ref, done } = mount();
    await done;
    mockProfile.mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      ref.current!.refreshProfile();
    });
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(ref.current!.refreshing).toBe(false);
    expect(ref.current!.profile).toEqual({ name: 'Ana' });
  });

  it('muestra el perfil aunque fallen sus lugares', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    mockPlaces.mockRejectedValue(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.profile).toEqual({ name: 'Ana' });
    expect(ref.current!.places).toEqual([]);
  });

  it('si ya había una solicitud entre los dos, lo dice y muestra cómo contestarla', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    const { ref, done } = mount();
    await done;
    mockSendRequest.mockRejectedValueOnce({ code: '23505' });
    mockStatus.mockResolvedValue({ isFriend: false, isPending: false, isRequested: true });
    await act(async () => ref.current!.sendRequest());
    expect(ref.current!.friendStatus.isRequested).toBe(true);
    expect(alertSpy).toHaveBeenCalledWith('Solicitud pendiente', 'Ya hay una solicitud entre ustedes.');
  });

  it('si retiraron la solicitud al aceptarla, lo dice y vuelve a ofrecer «Agregar»', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    mockStatus.mockResolvedValue({ isFriend: false, isPending: false, isRequested: true });
    const { ref, done } = mount();
    await done;
    mockAcceptRequest.mockRejectedValueOnce(new FriendRequestGoneError());
    await act(async () => ref.current!.acceptRequest());
    expect(ref.current!.friendStatus).toEqual({ isFriend: false, isPending: false, isRequested: false });
    expect(alertSpy).toHaveBeenCalledWith('Solicitud no disponible', 'Ya no hay una solicitud de esta persona.');
  });

  describe('con una carga lenta en camino', () => {
    const NONE = { isFriend: false, isPending: false, isRequested: false };
    const slow = (mock: any) => {
      let finish!: (value: unknown) => void;
      mock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      return (value: unknown) => act(async () => finish(value));
    };

    it('la solicitud recién enviada no regresa a «Agregar»', async () => {
      mockProfile.mockResolvedValue({ name: 'Ana' });
      const { ref, done } = mount();
      await done;
      const finishOld = slow(mockStatus);
      act(() => ref.current!.refreshProfile());
      mockStatus.mockResolvedValue({ ...NONE, isPending: true });
      await act(async () => ref.current!.sendRequest());
      expect(ref.current!.refreshing).toBe(false);
      await finishOld(NONE);
      expect(ref.current!.friendStatus.isPending).toBe(true);
    });

    it('lo recién editado no regresa a lo de antes', async () => {
      mockProfile.mockResolvedValue({ name: 'Ana' });
      const { ref, done } = mount('u1');
      await done;
      const finishOld = slow(mockProfile);
      act(() => ref.current!.refreshProfile());
      mockProfile.mockResolvedValue({ name: 'Ana Paula' });
      await act(async () => ref.current!.updateProfile({ name: 'Ana Paula' }));
      await finishOld({ name: 'Ana' });
      expect(ref.current!.profile).toEqual({ name: 'Ana Paula' });
    });

    it('sin cargas en camino no vuelve a pedir el perfil', async () => {
      mockProfile.mockResolvedValue({ name: 'Ana' });
      const { ref, done } = mount();
      await done;
      await act(async () => ref.current!.sendRequest());
      expect(mockProfile).toHaveBeenCalledTimes(1);
    });
  });

  it('cuenta amigos solo en el perfil propio', async () => {
    mockProfile.mockResolvedValue({ name: 'Ana' });
    const other = mount();
    await other.done;
    expect(other.ref.current!.friendCount).toBeUndefined();
    expect(mockFriendIds).not.toHaveBeenCalled();

    const own = mount('u1');
    await own.done;
    expect(own.ref.current!.friendCount).toBe(2);
  });
});
