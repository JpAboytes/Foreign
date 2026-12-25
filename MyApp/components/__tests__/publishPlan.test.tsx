import React from 'react';
import { afterEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockSession: { user: { id: string }; userProfile: { campusId: string } | null; loading: boolean } = {
  user: { id: 'yo' }, userProfile: { campusId: 'c1' }, loading: false,
};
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
const mockGetCampus = jest.fn<() => Promise<unknown>>();
jest.mock('../../services/campusService', () => ({ getCampus: () => mockGetCampus() }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({ getFriendIds: jest.fn() }));
jest.mock('../../services/planTipsService', () => ({ hasSeenPlanTips: jest.fn(), markPlanTipsSeen: jest.fn() }));
jest.mock('../../services/raiteTipsService', () => ({}));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockSession }));

import ErrorState from '../common/ErrorState';
import PlanForm from '../plans/PlanForm';
import PublishPlan from '../../app/extra/publishPlan';

let tree: TestRenderer.ReactTestRenderer;
afterEach(() => {
  act(() => tree.unmount());
});

const mexicali = { city: 'Mexicali', state: 'Baja California' };
const title = () => tree.root.findAll((node) => node.props.testID === 'plan-form-title')[0];

it('si no se pudo leer el campus no abre el formulario, y deja reintentar', async () => {
  mockGetCampus.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce(mexicali);
  await act(async () => { tree = TestRenderer.create(<PublishPlan />); });
  expect(title()).toBeUndefined();
  await act(async () => tree.root.findByType(ErrorState).props.onRetry());
  expect(title()).toBeDefined();
});

it('si el perfil llega con el formulario abierto, no ofrece «Mi campus» hasta conocer su hora', async () => {
  const session = mockSession;
  mockSession = { ...session, userProfile: null };
  await act(async () => { tree = TestRenderer.create(<PublishPlan />); });
  let resolve: (campus: unknown) => void = () => {};
  mockGetCampus.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
  mockSession = session;
  await act(async () => tree.update(<PublishPlan />));
  expect(tree.root.findByType(PlanForm).props.hasCampus).toBe(false);
  await act(async () => resolve(mexicali));
  expect(tree.root.findByType(PlanForm).props).toMatchObject({ hasCampus: true, campus: mexicali });
});

it('conserva lo escrito cuando la sesión se renueva', async () => {
  mockGetCampus.mockResolvedValueOnce(mexicali);
  await act(async () => { tree = TestRenderer.create(<PublishPlan />); });
  act(() => title().props.onChangeText('Tacos'));

  mockSession = { ...mockSession, user: { id: 'yo' }, loading: true };
  await act(async () => tree.update(<PublishPlan />));
  expect(title().props.value).toBe('Tacos');
});
