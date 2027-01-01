import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFns: Record<string, any> = {};
for (const name of [
  'listUpcomingPlans', 'listMyPlans', 'getPlan', 'joinPlan', 'leavePlan', 'cancelPlan', 'removeAttendee',
  'getFriendIds', 'hasConfirmedAdult', 'confirmAdult', 'hasSeenPlanTips', 'markPlanTipsSeen',
]) mockFns[name] = jest.fn();

// Declaración y no constante: los jest.mock corren antes que el resto del archivo.
function mockPick(...names: string[]) {
  return Object.fromEntries(names.map((name) => [name, (...a: any[]) => mockFns[name](...a)]));
}
jest.mock('../../services/planService', () => {
  class PlanError extends Error {
    status: string;
    constructor(reason: string) {
      super(reason);
      this.status = reason;
    }
  }
  return {
    PlanError,
    ...mockPick(
      'listUpcomingPlans', 'listMyPlans', 'getPlan', 'joinPlan', 'leavePlan', 'cancelPlan', 'removeAttendee',
    ),
  };
});
jest.mock('../../services/profileService', () => mockPick('getFriendIds'));
jest.mock('../../services/adultConfirmationService', () => mockPick('hasConfirmedAdult', 'confirmAdult'));
jest.mock('../../services/planTipsService', () => mockPick('hasSeenPlanTips', 'markPlanTipsSeen'));
jest.mock('../../services/raiteTipsService', () => ({}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { usePlans } from '../usePlans';
import { usePlanDetail } from '../usePlanDetail';
import { usePlanJoin } from '../usePlanJoin';
import { PlanError } from '../../services/planService';

let tree: TestRenderer.ReactTestRenderer;
function mount<T>(hook: () => T) {
  const ref = {} as { current: T };
  function Harness() {
    ref.current = hook();
    return null;
  }
  act(() => {
    tree = TestRenderer.create(<Harness />);
  });
  return ref;
}

beforeEach(() => {
  for (const fn of Object.values(mockFns)) fn.mockReset();
});
afterEach(() => {
  act(() => tree.unmount());
});

describe('usePlans', () => {
  it('se recupera de un error y conserva la lista si falla al actualizar', async () => {
    mockFns.listUpcomingPlans.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce([{ id: 'p1' }]);
    mockFns.listMyPlans.mockResolvedValue([]);
    const ref = mount(() => usePlans('yo', 'c1'));
    await act(async () => ref.current.load());
    expect(ref.current.error).toContain('No pudimos cargar');
    await act(async () => ref.current.reload());
    expect(ref.current).toMatchObject({ error: null, upcoming: [{ id: 'p1' }] });

    mockFns.listUpcomingPlans.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => ref.current.refresh());
    expect(ref.current.upcoming).toEqual([{ id: 'p1' }]);
    expect(ref.current.error).not.toBeNull();
  });
});

describe('usePlanDetail', () => {
  it('muestra el plan aunque falle la lista de amigos', async () => {
    mockFns.getPlan.mockResolvedValue({ id: 'p1' });
    mockFns.getFriendIds.mockRejectedValue(new Error('sin red'));
    const ref = mount(() => usePlanDetail('p1', 'yo'));
    await act(async () => void (await ref.current.load()));
    expect(ref.current).toMatchObject({ plan: { id: 'p1' }, friendIds: [], error: null, loading: false });
  });

  it('no da el plan por perdido mientras llega la sesión', async () => {
    const ref = mount(() => usePlanDetail('p1', null));
    await act(async () => void (await ref.current.load()));
    expect(ref.current.loading).toBe(true);
    expect(mockFns.getPlan).not.toHaveBeenCalled();
  });

  it('ignora el segundo toque y recarga aunque el servidor rechace', async () => {
    mockFns.getPlan.mockResolvedValue({ id: 'p1' });
    mockFns.getFriendIds.mockResolvedValue([]);
    mockFns.cancelPlan.mockRejectedValue(new Error('started'));
    const ref = mount(() => usePlanDetail('p1', 'yo'));
    await act(async () => {
      const first = ref.current.cancel();
      await ref.current.cancel();
      await expect(first).rejects.toThrow('started');
    });
    expect(mockFns.cancelPlan).toHaveBeenCalledTimes(1);
    expect(mockFns.getPlan).toHaveBeenCalledTimes(1);
    expect(ref.current.busy).toBe(false);
  });

  type Detail = ReturnType<typeof usePlanDetail>;
  const saved: [string, string, object, (plan: Detail) => Promise<void>][] = [
    ['salir', 'leavePlan', { status: 'active', myStatus: 'left', people: [] }, (plan) => plan.leave()],
    ['cancelar', 'cancelPlan', { status: 'cancelled', myStatus: 'going', people: [] }, (plan) => plan.cancel()],
    ['quitar a alguien', 'removeAttendee', { status: 'active', myStatus: 'going', people: [{ id: 'yo' }] }, (plan) => plan.remove('ana')],
  ];

  it.each(saved)('%s: si se perdió la respuesta pero sí se guardó, no es una falla', async (_name, fn, after, operate) => {
    mockFns[fn].mockRejectedValue(new Error('sin red'));
    mockFns.getPlan.mockResolvedValue(after);
    mockFns.getFriendIds.mockResolvedValue([]);
    const ref = mount(() => usePlanDetail('p1', 'yo'));
    await act(async () => {
      await expect(operate(ref.current)).resolves.toBeUndefined();
    });
    expect(ref.current).toMatchObject({ plan: after, busy: false });
  });

  it.each(saved)('%s: si no se guardó, sí avisa', async (_name, fn, _after, operate) => {
    mockFns[fn].mockRejectedValue(new Error('sin red'));
    mockFns.getPlan.mockResolvedValue({ status: 'active', myStatus: 'going', people: [{ id: 'yo' }, { id: 'ana' }] });
    mockFns.getFriendIds.mockResolvedValue([]);
    const ref = mount(() => usePlanDetail('p1', 'yo'));
    await act(async () => {
      await expect(operate(ref.current)).rejects.toThrow('sin red');
    });
    expect(ref.current.busy).toBe(false);
  });
});

describe('usePlanJoin', () => {
  const mountJoin = () => {
    const settled = jest.fn();
    return { settled, ref: mount(() => usePlanJoin('yo', settled)) };
  };

  it('la primera vez pide leer los consejos y declarar la edad; al aceptar, confirma', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(false);
    mockFns.hasSeenPlanTips.mockResolvedValue(false);
    const { ref, settled } = mountJoin();
    await act(async () => ref.current.join('p1'));
    expect(ref.current.safety).toMatchObject({ visible: true, needsAdult: true });
    expect(ref.current.joiningId).toBeNull();
    expect(mockFns.joinPlan).not.toHaveBeenCalled();

    await act(async () => ref.current.safety.onAccept());
    expect(mockFns.confirmAdult).toHaveBeenCalledTimes(1);
    expect(mockFns.markPlanTipsSeen).toHaveBeenCalledWith('yo');
    expect(mockFns.joinPlan).toHaveBeenCalledWith('p1', false);
    expect(settled).toHaveBeenCalledWith('p1', null);
  });

  it('avisa si va alguien bloqueado y solo confirma si la persona acepta', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(true);
    mockFns.hasSeenPlanTips.mockResolvedValue(true);
    mockFns.joinPlan.mockRejectedValueOnce(new PlanError('blocked_attendee' as const)).mockResolvedValue(undefined);
    const { ref, settled } = mountJoin();
    await act(async () => ref.current.join('p1'));
    expect(ref.current.blocked.visible).toBe(true);
    expect(settled).not.toHaveBeenCalled();

    await act(async () => ref.current.blocked.onAccept());
    expect(mockFns.joinPlan).toHaveBeenLastCalledWith('p1', true);
    expect(ref.current.blocked.visible).toBe(false);
    expect(settled).toHaveBeenCalledWith('p1', null);
  });

  it('si ya iba, abre el plan en vez de decir que no quedó', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(true);
    mockFns.hasSeenPlanTips.mockResolvedValue(true);
    mockFns.joinPlan.mockRejectedValue(new PlanError('already_going'));
    const { ref, settled } = mountJoin();
    await act(async () => ref.current.join('p1'));
    expect(settled).toHaveBeenCalledWith('p1', null);
  });

  it('dos toques confirman una vez y el rechazo llega a la pantalla', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(true);
    mockFns.hasSeenPlanTips.mockResolvedValue(true);
    mockFns.joinPlan.mockRejectedValue(new PlanError('full'));
    const { ref, settled } = mountJoin();
    await act(async () => {
      await Promise.all([ref.current.join('p1'), ref.current.join('p1')]);
    });
    expect(mockFns.joinPlan).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledWith('p1', expect.objectContaining({ status: 'full' }));
    expect(ref.current.joiningId).toBeNull();
  });
});
