import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockBack = jest.fn();
const mockUpdate: any = jest.fn();
const mockRefresh: any = jest.fn();
const mockUser: { current: any } = { current: null };

const mockRequest: any = jest.fn();
const mockPush = jest.fn();
const mockRouter = { push: mockPush, back: mockBack, replace: jest.fn(), canGoBack: () => true };
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]),
}));
jest.mock('../../services/universityService', () => ({ getMyUniversityRequest: () => mockRequest() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser.current }));
jest.mock('../../services/profileService', () => ({ updateUserProfile: (...a: any[]) => mockUpdate(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../profile/CampusPicker', () => () => null);
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));

import CampusPicker from '../profile/CampusPicker';
import CompleteProfileScreen from '../../app/extra/completeProfile';

let tree: TestRenderer.ReactTestRenderer;
const byId = (id: string) => tree.root.findAllByProps({ testID: id })[0];
const press = (id: string) => act(async () => { await byId(id).props.onPress(); });
const mount = async (profile: any) => {
  mockUser.current = {
    user: { id: 'u1' },
    userProfile: { uid: 'u1', interests: [], ...profile },
    refreshProfile: mockRefresh,
  };
  await act(async () => { tree = TestRenderer.create(<CompleteProfileScreen />); });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdate.mockReset().mockResolvedValue(undefined);
  mockRequest.mockReset().mockResolvedValue(null);
  mockRefresh.mockReset().mockResolvedValue(undefined);
});

describe('Completa tu perfil', () => {
  it('se puede saltar sin guardar nada', async () => {
    await mount({ name: 'Ana' });
    await press('complete-profile-skip');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('guarda campus e intereses, refresca el perfil y cierra', async () => {
    await mount({ name: 'Ana' });
    await act(async () => {
      tree.root.findByType(CampusPicker as any).props.onChange({ campusId: 'c1', university: 'CETYS' });
    });
    await press('complete-profile-interest-música');
    await press('complete-profile-save');
    expect(mockUpdate).toHaveBeenCalledWith('u1', {
      campusId: 'c1', university: 'CETYS', originState: '', interests: ['música'],
    });
    expect(mockRefresh).toHaveBeenCalledTimes(2);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('con la universidad escrita a mano ofrece solicitarla, o ver la solicitud si ya está en revisión', async () => {
    await mount({ name: 'Ana', university: 'Universidad Costa Azul' });
    await press('complete-profile-request');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/extra/requestUniversity', params: {},
    });
    mockRequest.mockResolvedValue({ status: 'in_review' });
    await mount({ name: 'Ana', university: 'Universidad Costa Azul' });
    expect(byId('complete-profile-request')).toBeUndefined();
    await press('complete-profile-in-review');
    expect(mockPush).toHaveBeenLastCalledWith('/extra/universityRequest');
  });

  it('al volver con un campus ya guardado no lo pisa, y conserva lo demás', async () => {
    await mount({ name: 'Ana' });
    await press('complete-profile-interest-música');
    mockUser.current = { ...mockUser.current, userProfile: { uid: 'u1', name: 'Ana', interests: [], campusId: 'c1', university: 'CETYS' } };
    await act(async () => { tree.update(<CompleteProfileScreen />); });
    await press('complete-profile-save');
    expect(mockUpdate).toHaveBeenCalledWith('u1', {
      campusId: 'c1', university: 'CETYS', originState: '', interests: ['música'],
    });
  });

  it('si el estado y los gustos guardados llegan después de abrir, no los borra', async () => {
    await mount({ name: 'Ana' });
    mockUser.current = {
      ...mockUser.current,
      userProfile: { uid: 'u1', name: 'Ana', interests: ['arte'], originState: 'Sonora', campusId: 'c1', university: 'CETYS' },
    };
    await act(async () => { tree.update(<CompleteProfileScreen />); });
    await press('complete-profile-interest-música');
    await press('complete-profile-save');
    expect(mockUpdate).toHaveBeenCalledWith('u1', {
      campusId: 'c1', university: 'CETYS', originState: 'Sonora', interests: ['arte', 'música'],
    });
  });

  it('pide el nombre solo si falta', async () => {
    await mount({ name: '' });
    await press('complete-profile-save');
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(byId('complete-profile-error')).toBeTruthy();
    await act(async () => { byId('complete-profile-name').props.onChangeText(' Ana '); });
    await press('complete-profile-save');
    expect(mockUpdate).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'Ana' }));
  });

  it('si falla el guardado muestra el error y no cierra', async () => {
    mockUpdate.mockRejectedValue(new Error('red'));
    await mount({ name: 'Ana' });
    await press('complete-profile-save');
    expect(JSON.stringify(tree.toJSON())).toContain('No pudimos guardar tu perfil');
    expect(mockBack).not.toHaveBeenCalled();
  });
});
