import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { Alert } from '../../utils/alerts';

const mockPush = jest.fn();
const mockProfile: any = jest.fn();
const mockPosts: any = jest.fn();
const mockPlaces: any = jest.fn();
const mockStatus: any = jest.fn();
const mockUpdate: any = jest.fn();
const mockRemove: any = jest.fn();
const mockBadge: any = jest.fn();
const mockVerification: any = jest.fn();
const mockRequest: any = jest.fn();
const mockUser: any = { user: { id: 'yo' }, refreshProfile: jest.fn(async () => undefined) };

jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../profile/ProfileEditForm', () => ({ __esModule: true, default: () => null }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser }));
jest.mock('../../hooks/useModeration', () => ({ useModeration: () => ({ openReportMenu: jest.fn(), confirmBlock: jest.fn() }) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/campusService', () => ({
  getCampus: async () => ({ id: 'c1', shortName: 'CETYS', campus: 'Mexicali', city: 'Mexicali' }),
  campusLabel: () => 'CETYS, Mexicali',
}));
jest.mock('../../services/mapService', () => ({ getLocationsByUser: (...a: any[]) => mockPlaces(...a) }));
jest.mock('../../services/profileService', () => ({
  getUserProfileById: (...a: any[]) => mockProfile(...a),
  getUserPosts: (...a: any[]) => mockPosts(...a),
  checkFriendshipStatus: (...a: any[]) => mockStatus(...a),
  getFriendIds: async () => ['a'],
  updateUserProfile: (...a: any[]) => mockUpdate(...a),
  removeFriend: (...a: any[]) => mockRemove(...a),
}));

jest.mock('../../services/universityService', () => ({
  getUniversityBadge: (...a: any[]) => mockBadge(...a),
  getMyVerification: () => mockVerification(),
  getMyUniversityRequest: () => mockRequest(),
}));

import ProfileView from '../profile/ProfileView';

const render = async (userId?: string) => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<ProfileView userId={userId} left={null} />);
  });
  return tree;
};
const labels = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.findAll((node) => typeof node.props.accessibilityLabel === 'string').map((node) => node.props.accessibilityLabel);
const text = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join('')).join('|');

describe('perfil', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfile.mockResolvedValue({ uid: 'x', name: 'Diego R.', originState: 'Sonora', campusId: 'c1', interests: ['música', 'café'] });
    mockPosts.mockResolvedValue([{ id: 'p1', image: 'https://x/1.jpg', createdAt: '2026-12-20T12:00:00' }]);
    mockPlaces.mockResolvedValue([{ id: 'l1', title: 'Café Alba', type: ['restaurant'] }]);
    mockBadge.mockResolvedValue(null);
    mockVerification.mockResolvedValue({ status: 'verified', university: 'CETYS' });
    mockRequest.mockResolvedValue(null);
    mockStatus.mockResolvedValue({ isFriend: true, isPending: false, isRequested: false });
  });

  it('muestra portada, ruta, números, sellos y postales de otra persona', async () => {
    const tree = await render('x');
    expect(labels(tree)).toEqual(
      expect.arrayContaining(['Última foto de Diego R.', 'De Sonora a CETYS, Mexicali', '1 postal', '1 lugar', 'Café Alba', 'Reportar usuario', 'Bloquear usuario'])
    );
    expect(labels(tree)).not.toContain('1 amigo');
    expect(labels(tree)).not.toContain('Editar perfil');
    act(() => tree.root.findAllByProps({ testID: 'profile-post-p1' })[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/extra/post?id=p1');
  });

  it('sin postales ni lugares invita a mandar la primera y no pinta sellos', async () => {
    mockPosts.mockResolvedValue([]);
    mockPlaces.mockResolvedValue([]);
    const tree = await render();
    expect(text(tree)).toContain('Manda tu primera postal');
    expect(tree.root.findAllByProps({ testID: 'profile-stamps' })).toHaveLength(0);
    expect(labels(tree)).toEqual(expect.arrayContaining(['1 amigo', 'Cambiar foto de perfil', 'Editar perfil']));
  });

  it('pregunta antes de eliminar a un amigo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render('x');
    act(() => tree.root.findAllByProps({ title: 'Eliminar amigo' })[0].props.onPress());
    expect(mockRemove).not.toHaveBeenCalled();
    const buttons: any = alert.mock.calls[0][2];
    await act(async () => buttons[1].onPress());
    expect(mockRemove).toHaveBeenCalledWith('yo', 'x');
  });

  const pressId = (tree: TestRenderer.ReactTestRenderer, id: string) =>
    act(() => tree.root.findAllByProps({ testID: id })[0].props.onPress());
  const shows = (tree: TestRenderer.ReactTestRenderer, id: string) => tree.root.findAllByProps({ testID: id }).length > 0;

  it('la insignia ajena explica qué comprueba y no enseña el estado', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockBadge.mockResolvedValue('CETYS');
    const tree = await render('x');
    expect(labels(tree)).toContain('Correo verificado, CETYS. Qué significa');
    expect(shows(tree, 'profile-university-status')).toBe(false);
    expect(mockVerification).not.toHaveBeenCalled();
    pressId(tree, 'profile-badge');
    expect(alert.mock.calls.at(-1)?.[1]).toContain('Diego confirmó un correo de CETYS');
  });

  it('en revisión muestra la píldora, sin fila, y abre la solicitud', async () => {
    mockVerification.mockResolvedValue({ status: 'none' });
    mockRequest.mockResolvedValue({ status: 'in_review' });
    const tree = await render();
    expect(shows(tree, 'profile-badge')).toBe(false);
    expect(shows(tree, 'profile-university-status')).toBe(false);
    pressId(tree, 'profile-in-review');
    expect(mockPush).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('vencida quita la insignia y lleva a renovar; si falla la consulta no muestra nada', async () => {
    mockVerification.mockResolvedValue({ status: 'expired', university: 'CETYS' });
    let tree = await render();
    expect(shows(tree, 'profile-badge')).toBe(false);
    pressId(tree, 'profile-university-status');
    expect(mockPush).toHaveBeenCalledWith('/extra/verifyUniversity');
    mockVerification.mockRejectedValue(new Error('red'));
    tree = await render();
    expect(text(tree)).toContain('Diego R.');
    expect(shows(tree, 'profile-university-status')).toBe(false);
  });
});
