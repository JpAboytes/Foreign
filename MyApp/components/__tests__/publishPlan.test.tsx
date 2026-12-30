import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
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
const mockPublish = jest.fn<(...a: unknown[]) => Promise<string>>();
const mockFind = jest.fn<(...a: unknown[]) => Promise<string | null>>();
jest.mock('../../services/planService', () => ({
  ...jest.requireActual<object>('../../services/planService'),
  publishPlan: (...a: unknown[]) => mockPublish(...a),
  findPublishedPlan: (...a: unknown[]) => mockFind(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({ getFriendIds: jest.fn() }));
jest.mock('../../services/planTipsService', () => ({ hasSeenPlanTips: jest.fn(), markPlanTipsSeen: jest.fn() }));
jest.mock('../../services/raiteTipsService', () => ({}));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockSession }));

import ErrorState from '../common/ErrorState';
import PlanForm from '../plans/PlanForm';
import { PlanError } from '../../services/planService';
import PublishPlan from '../../app/extra/publishPlan';

let tree: TestRenderer.ReactTestRenderer;
afterEach(() => {
  act(() => tree.unmount());
  mockPublish.mockReset();
  mockFind.mockReset();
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

describe('reintentar', () => {
  const input = {
    title: 'Tacos', category: 'food', place: 'Centro', startsAt: new Date('2027-01-11T04:00:00Z'),
    startsTz: 'America/Tijuana', capacity: 8, visibility: 'campus', details: '', photo: null,
  } as const;
  const save = (changes = {}) => tree.root.findByType(PlanForm).props.onSave({ ...input, ...changes });

  beforeEach(async () => {
    mockSession = { ...mockSession, loading: false };
    mockGetCampus.mockResolvedValueOnce(mexicali);
    await act(async () => { tree = TestRenderer.create(<PublishPlan />); });
  });

  it('si el plan sí había llegado no lo publica otra vez', async () => {
    mockPublish.mockRejectedValueOnce(new Error('sin red'));
    await expect(save()).rejects.toThrow('sin red');
    mockFind.mockResolvedValueOnce('p1');
    await expect(save()).resolves.toBe('p1');
    expect(mockPublish).toHaveBeenCalledTimes(1);
  });

  it('si no había llegado lo publica, y mientras no pueda comprobarlo no manda nada', async () => {
    mockPublish.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce('p2');
    await expect(save()).rejects.toThrow();
    mockFind.mockRejectedValueOnce(new Error('sigue sin red')).mockResolvedValueOnce(null);
    await expect(save()).rejects.toThrow('sigue sin red');
    expect(mockPublish).toHaveBeenCalledTimes(1);
    await expect(save()).resolves.toBe('p2');
  });

  it('no busca si la base lo rechazó o si cambió el plan', async () => {
    mockPublish
      .mockRejectedValueOnce(new PlanError('too_many_active'))
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValueOnce('p3');
    await expect(save()).rejects.toThrow();
    await expect(save()).rejects.toThrow('sin red');
    await expect(save({ title: 'Sushi' })).resolves.toBe('p3');
    expect(mockFind).not.toHaveBeenCalled();
  });
});
