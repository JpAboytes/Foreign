import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockCampus: any = jest.fn();
const mockPlaces: any = jest.fn();
const mockUser: { current: any } = { current: null };
jest.mock('expo-router', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]) }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser.current }));
jest.mock('../../services/campusService', () => ({ getCampus: (...a: any[]) => mockCampus(...a) }));
const mockGetProfile: any = jest.fn();
const mockFriendIds: any = jest.fn();
jest.mock('../../services/userService', () => ({ getUserProfile: (...a: any[]) => mockGetProfile(...a) }));
jest.mock('../../services/profileService', () => ({ getFriendIds: () => mockFriendIds() }));
jest.mock('../../services/mapService', () => ({ getMapPlaces: (...a: any[]) => mockPlaces(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useMapData } from '../useMapData';

const campus = { id: 'c1', latitude: 32.65, longitude: -115.41 };
const phone = { latitude: 19, longitude: -99 };
const ref: { current: ReturnType<typeof useMapData> } = { current: null as any };
const Harness = ({ location, status }: any) => { ref.current = useMapData(location, status); return null; };
const mount = async (location: any, status: any) => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(<Harness location={location} status={status} />); });
  return tree;
};

beforeEach(() => {
  mockGetProfile.mockReset().mockImplementation(async (id: string) => ({ uid: id, name: 'Ana' }));
  mockFriendIds.mockReset().mockResolvedValue(['f1']);
  mockCampus.mockReset().mockResolvedValue(campus);
  mockPlaces.mockReset().mockResolvedValue([{ id: 'p' }]);
  mockUser.current = { user: { id: 'me' }, userProfile: { campusId: 'c1', university: 'CETYS' }, loading: false };
});

describe('useMapData', () => {
  it('busca a 30 km del campus aunque el teléfono esté en otro lado', async () => {
    await mount(phone, 'ready');
    expect(mockPlaces).toHaveBeenCalledWith({ latitude: 32.65, longitude: -115.41 }, 30, ['me', 'f1']);
    expect(ref.current).toMatchObject({ ready: true, isLoading: false, friends: [{ id: 'f1', name: 'Ana' }] });
  });

  it('si fallan los nombres de los amigos lo dice y al recargar se recupera', async () => {
    mockGetProfile.mockRejectedValueOnce(new Error('red'));
    await mount(phone, 'ready');
    expect(ref.current).toMatchObject({ friends: [], friendsStatus: 'error' });
    await act(async () => { ref.current.reload(); });
    expect(ref.current).toMatchObject({ friends: [{ id: 'f1' }], friendsStatus: 'ready' });
  });

  it('al quedarse sin amigos la lista se vacía', async () => {
    await mount(phone, 'ready');
    mockFriendIds.mockResolvedValue([]);
    await act(async () => { ref.current.reload(); });
    expect(ref.current).toMatchObject({ friends: [], friendsStatus: 'ready' });
  });

  it('sin permiso abre en el campus', async () => {
    await mount(null, 'denied');
    expect(ref.current).toMatchObject({ ready: true, center: campus });
  });

  it('sin permiso ni campus abre sin centro', async () => {
    mockUser.current.userProfile = {};
    await mount(null, 'denied');
    expect(ref.current).toMatchObject({ ready: true, center: null });
    expect(mockPlaces).toHaveBeenCalledWith(null, 30, ['me', 'f1']);
  });

  it('espera a que se resuelva el permiso', async () => {
    const tree = await mount(null, 'loading');
    expect(ref.current.ready).toBe(false);
    expect(mockPlaces).not.toHaveBeenCalled();
    await act(async () => { tree.update(<Harness location={null} status="denied" />); });
    expect(mockPlaces).toHaveBeenCalledTimes(1);
  });

  it('si falla el campus, el mapa abre igual', async () => {
    mockCampus.mockRejectedValue(new Error('red'));
    await mount(phone, 'ready');
    expect(ref.current).toMatchObject({ ready: true, center: phone });
  });

  it('reintentar vuelve a pedir el campus que falló', async () => {
    mockCampus.mockRejectedValueOnce(new Error('red'));
    await mount(null, 'denied');
    expect(ref.current).toMatchObject({ campusFailed: true, center: null });
    await act(async () => { ref.current.reload(); });
    expect(ref.current).toMatchObject({ campusFailed: false, center: campus });
    expect(mockPlaces).toHaveBeenLastCalledWith({ latitude: 32.65, longitude: -115.41 }, 30, ['me', 'f1']);
  });

  it('renovar la sesión no cierra el mapa ya abierto', async () => {
    const tree = await mount(null, 'denied');
    mockUser.current = { ...mockUser.current, loading: true };
    await act(async () => { tree.update(<Harness location={null} status="denied" />); });
    expect(ref.current.ready).toBe(true);
  });

  it('expone el error y se recupera', async () => {
    mockPlaces.mockRejectedValueOnce(new Error('red'));
    await mount(null, 'denied');
    expect(ref.current.error).toContain('No se pudieron cargar los lugares');
    await act(async () => { ref.current.reload(); });
    expect(ref.current).toMatchObject({ error: null, isLoading: false, locations: [{ id: 'p' }] });
  });
});
