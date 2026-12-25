import React from 'react';
import { afterEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockSession = { user: { id: 'yo' }, userProfile: { campusId: 'c1' }, loading: false };
jest.mock('../../utils/features', () => ({ plansEnabled: () => true }));
jest.mock('expo-router', () => ({
  usePreventRemove: () => {},
  useRouter: () => ({}),
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 100 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../ui/SelectField', () => ({ __esModule: true, default: () => null }));
jest.mock('../ui/CardListSkeleton', () => ({ __esModule: true, default: () => null }));
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({ getFriendIds: jest.fn() }));
jest.mock('../../services/planTipsService', () => ({ hasSeenPlanTips: jest.fn(), markPlanTipsSeen: jest.fn() }));
jest.mock('../../services/raiteTipsService', () => ({}));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockSession }));

import PublishPlan from '../../app/extra/publishPlan';

let tree: TestRenderer.ReactTestRenderer;
afterEach(() => {
  act(() => tree.unmount());
});

it('conserva lo escrito cuando la sesión se renueva', async () => {
  await act(async () => { tree = TestRenderer.create(<PublishPlan />); });
  const title = () => tree.root.findAll((node) => node.props.testID === 'plan-form-title')[0];
  act(() => title().props.onChangeText('Tacos'));

  mockSession = { ...mockSession, user: { id: 'yo' }, loading: true };
  await act(async () => tree.update(<PublishPlan />));
  expect(title().props.value).toBe('Tacos');
});
