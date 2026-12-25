import React from 'react';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockList = jest.fn<(...a: any[]) => Promise<any[]>>();
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => any) => require('react').useEffect(effect, [effect]) }));
jest.mock('../../services/planService', () => ({ listUpcomingPlans: (...a: any[]) => mockList(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useTodayPlans } from '../useTodayPlans';

// 10 de enero de 2027, 6:30 p.m. en Tijuana.
const NOW = Date.parse('2027-01-11T02:30:00Z');
const plan = (id: string, startsAt: string) => ({ id, startsAt, startsTz: 'America/Tijuana' });
const tonight = plan('hoy', '2027-01-11T04:00:00Z');

let tree: TestRenderer.ReactTestRenderer;
let current: ReturnType<typeof useTodayPlans>;
const mount = (enabled: boolean) => {
  function Harness() {
    current = useTodayPlans('yo', 'c1', enabled);
    return null;
  }
  return act(async () => { tree = TestRenderer.create(<Harness />); });
};

beforeEach(() => {
  mockList.mockReset();
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

it('apagado no consulta ni muestra nada', async () => {
  await mount(false);
  expect(mockList).not.toHaveBeenCalled();
  expect(current.plans).toBeNull();
});

it('deja solo los de hoy en el lugar del plan y los conserva si falla al actualizar', async () => {
  mockList.mockResolvedValueOnce([tonight, plan('madrugada', '2027-01-11T09:00:00Z')]).mockRejectedValueOnce(new Error('sin red'));
  await mount(true);
  expect(current.plans).toEqual([tonight]);
  await act(async () => current.refresh());
  expect(current.plans).toEqual([tonight]);
});

it('si la primera lectura falla no dice que no hay planes', async () => {
  mockList.mockRejectedValue(new Error('sin red'));
  await mount(true);
  expect(current.plans).toBeNull();
});
