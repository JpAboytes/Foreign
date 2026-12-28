import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockAuthChange: (user: any) => void;
const mockProfile: any = jest.fn();
const mockByUniversity: any = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
// El mock que trae Reanimated no arranca sin su parte nativa.
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: any, ...args: any[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { FlatList, View } = jest.requireActual<any>('react-native');
  return {
    __esModule: true,
    default: { FlatList, View },
    useSharedValue: (value: any) => require('react').useRef({ value }).current,
    useAnimatedStyle: (style: any) => style(),
    useAnimatedScrollHandler: () => undefined,
    useAnimatedReaction: () => undefined,
    useReducedMotion: () => false,
  };
});
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 76 }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../feed/HomeHero', () => ({ __esModule: true, default: () => null, EmptyHero: () => null, HERO_OVERLAP: 32 }));
jest.mock('../feed/PostcardStack', () => ({ __esModule: true, default: () => null }));
jest.mock('../feed/InviteCard', () => ({ __esModule: true, default: () => null }));
jest.mock('../plans/TodayPlans', () => ({ __esModule: true, default: () => null }));
jest.mock('../raites/RaiteCard', () => ({ __esModule: true, default: () => null }));
jest.mock('../suggestions/SuggestionRow', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../hooks/useHometownRaite', () => ({ useHometownRaite: () => null }));
jest.mock('../../hooks/useTodayPlans', () => ({ useTodayPlans: () => ({ plans: null, refresh: jest.fn() }) }));
jest.mock('../../hooks/useSuggestions', () => ({
  useSuggestions: () => ({ suggestions: [], requests: {}, refresh: jest.fn(), add: jest.fn() }),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/auth', () => ({
  subscribeToAuthChanges: (cb: any) => {
    mockAuthChange = cb;
    return () => {};
  },
}));
jest.mock('../../services/userService', () => ({ getUserProfile: (...a: any[]) => mockProfile(...a) }));
jest.mock('../../services/pendingPhotoService', () => ({ uploadPendingProfilePhoto: async () => null }));
jest.mock('../../services/postService', () => ({
  getPostsByUniversity: (...a: any[]) => mockByUniversity(...a),
  getPostsByFriends: async () => [],
}));
jest.mock('../../services/profileService', () => ({ getFriendIds: async () => [] }));
jest.mock('../../services/moderationService', () => ({ getBlockedIds: async () => [] }));

import FeedScreen from '../../app/(drawer)/(tabs)/feed';
import ErrorState from '../common/ErrorState';
import { UserProvider } from '../../context/UserContext';

const profile = { uid: 'yo', name: 'Sofía', university: 'CETYS', campusId: 'c1', originState: 'Durango' };

let tree: TestRenderer.ReactTestRenderer;
const shows = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const retry = () => tree.root.findByType(ErrorState).props.onRetry();

afterEach(() => { act(() => { tree.unmount(); }); });

beforeEach(async () => {
  mockProfile.mockReset();
  mockByUniversity.mockReset().mockResolvedValue([]);
  await act(async () => {
    tree = TestRenderer.create(<UserProvider><FeedScreen /></UserProvider>);
  });
});

describe('Inicio cuando no carga el perfil', () => {
  it('avisa en vez de quedarse cargando, y al reintentar muestra las postales', async () => {
    mockProfile.mockRejectedValueOnce(new Error('sin red'));
    expect(shows('feed-loading')).toBe(true);
    await act(async () => mockAuthChange({ id: 'yo' }));
    expect(shows('feed-loading')).toBe(false);
    expect(shows('feed-profile-error')).toBe(true);

    let finish!: (value: any) => void;
    mockProfile.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await act(async () => { retry(); });
    expect(shows('feed-loading')).toBe(true);

    await act(async () => finish(profile));
    expect(mockByUniversity).toHaveBeenCalledWith('CETYS');
    expect(shows('feed-profile-error')).toBe(false);
    expect(shows('feed-list')).toBe(true);
  });

  it('si vuelve a fallar, deja reintentar otra vez', async () => {
    mockProfile.mockRejectedValue(new Error('sin red'));
    await act(async () => mockAuthChange({ id: 'yo' }));
    await act(async () => { retry(); });
    expect(shows('feed-profile-error')).toBe(true);
  });

  it('con el perfil cargado, una recarga que falla no quita las postales', async () => {
    mockProfile.mockResolvedValueOnce(profile);
    await act(async () => mockAuthChange({ id: 'yo' }));
    mockProfile.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => mockAuthChange({ id: 'yo' }));
    expect(shows('feed-list')).toBe(true);
  });
});
