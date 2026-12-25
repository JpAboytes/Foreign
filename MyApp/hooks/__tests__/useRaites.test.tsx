import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFns: Record<string, any> = {};
for (const name of [
  'getVerifiedUniversity', 'sendUniversityCode', 'confirmUniversityCode', 'listAvailableRaites', 'listMyRaites',
  'getRaiteDetail', 'requestSeat', 'hasConfirmedAdult', 'hasSeenRaiteTips', 'confirmAdult', 'markRaiteTipsSeen',
  'getBlockedIds',
]) mockFns[name] = jest.fn();

// Declaración y no constante: los jest.mock corren antes que el resto del archivo.
function mockPick(...names: string[]) {
  return Object.fromEntries(names.map((name) => [name, (...a: any[]) => mockFns[name](...a)]));
}
jest.mock('../../services/universityService', () =>
  mockPick('getVerifiedUniversity', 'sendUniversityCode', 'confirmUniversityCode'));
jest.mock('../../services/raiteTripService', () =>
  mockPick('listAvailableRaites', 'listMyRaites', 'getRaiteDetail', 'requestSeat'));
jest.mock('../../services/adultConfirmationService', () => mockPick('hasConfirmedAdult', 'confirmAdult'));
jest.mock('../../services/raiteTipsService', () => mockPick('hasSeenRaiteTips', 'markRaiteTipsSeen'));
jest.mock('../../services/moderationService', () => ({
  ...mockPick('getBlockedIds'),
  excludeBlocked: (items: any[], ids: string[], authorOf: (item: any) => string) =>
    items.filter((item) => !ids.includes(authorOf(item))),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useRaites } from '../useRaites';
import { useRaiteDetail } from '../useRaiteDetail';
import { useRaiteSafety } from '../useRaiteSafety';
import { useUniversityVerification } from '../useUniversityVerification';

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

// Detiene la cuenta regresiva para reenviar el código.
afterEach(() => {
  act(() => tree.unmount());
});

describe('useRaites', () => {
  it('sin verificar no pide raites', async () => {
    mockFns.getVerifiedUniversity.mockResolvedValue(null);
    const ref = mount(() => useRaites('u1'));
    await act(async () => ref.current.load());
    expect(ref.current).toMatchObject({ university: null, loading: false, error: null });
    expect(mockFns.listAvailableRaites).not.toHaveBeenCalled();
  });

  it('quita los de personas bloqueadas y se recupera de un error', async () => {
    mockFns.getVerifiedUniversity.mockRejectedValueOnce(new Error('sin red')).mockResolvedValue('CETYS');
    mockFns.listAvailableRaites.mockResolvedValue([{ driver: { id: 'a' } }, { driver: { id: 'b' } }]);
    mockFns.listMyRaites.mockResolvedValue([]);
    mockFns.getBlockedIds.mockResolvedValue(['b']);
    const ref = mount(() => useRaites('u1'));
    await act(async () => ref.current.load());
    expect(ref.current.error).toContain('No pudimos cargar');
    await act(async () => ref.current.reload());
    expect(ref.current.error).toBeNull();
    expect(ref.current.available).toEqual([{ driver: { id: 'a' } }]);
  });
});

describe('useRaiteDetail', () => {
  it('ignora el segundo toque y recarga aunque el servidor rechace', async () => {
    mockFns.getRaiteDetail.mockResolvedValue({ mySeat: null });
    const ref = mount(() => useRaiteDetail('r1', 'u1'));
    await act(async () => ref.current.load());

    mockFns.requestSeat.mockRejectedValue(new Error('full'));
    let first: Promise<void>;
    await act(async () => {
      first = ref.current.request();
      await ref.current.request();
      await expect(first).rejects.toThrow('full');
    });
    expect(mockFns.requestSeat).toHaveBeenCalledTimes(1);
    expect(mockFns.getRaiteDetail).toHaveBeenCalledTimes(2);
    expect(ref.current.busy).toBe(false);
  });
});

describe('useRaiteSafety', () => {
  it('la primera vez guarda la acción hasta declarar 18 años', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(false);
    mockFns.hasSeenRaiteTips.mockResolvedValue(false);
    const action = jest.fn();
    const ref = mount(() => useRaiteSafety('u1'));
    await act(async () => ref.current.guard(action));
    expect(ref.current.sheet).toMatchObject({ visible: true, needsAdult: true });
    expect(action).not.toHaveBeenCalled();
    await act(async () => ref.current.sheet.onAccept());
    expect(mockFns.confirmAdult).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
    expect(ref.current.sheet.visible).toBe(false);
  });

  it('si ya declaró en roomies solo muestra los consejos', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(true);
    mockFns.hasSeenRaiteTips.mockResolvedValue(false);
    const ref = mount(() => useRaiteSafety('u1'));
    await act(async () => ref.current.guard(jest.fn()));
    expect(ref.current.sheet).toMatchObject({ visible: true, needsAdult: false });
    await act(async () => ref.current.sheet.onAccept());
    expect(mockFns.confirmAdult).not.toHaveBeenCalled();
  });

  it('si ya se vio todo, espera a que la acción termine para que el botón siga ocupado', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(true);
    mockFns.hasSeenRaiteTips.mockResolvedValue(true);
    let finish = () => {};
    const action = () => new Promise<void>((resolve) => (finish = resolve));
    const ref = mount(() => useRaiteSafety('u1'));
    let done = false;
    await act(async () => {
      void ref.current.guard(action).then(() => (done = true));
    });
    expect(done).toBe(false);
    await act(async () => finish());
    expect(done).toBe(true);
    expect(ref.current.sheet.visible).toBe(false);
  });

  it('cerrar olvida la acción, y si no se guarda no continúa', async () => {
    mockFns.hasConfirmedAdult.mockResolvedValue(false);
    mockFns.confirmAdult.mockRejectedValue(new Error('sin red'));
    const action = jest.fn();
    const ref = mount(() => useRaiteSafety('u1'));
    await act(async () => ref.current.guard(action));
    await act(async () => ref.current.sheet.onAccept());
    expect(ref.current.sheet.error).toContain('conexión');
    act(() => ref.current.sheet.onClose());
    expect(action).not.toHaveBeenCalled();
    expect(ref.current.sheet.visible).toBe(false);
  });
});

describe('useUniversityVerification', () => {
  const onVerified = jest.fn();
  const atCode = async () => {
    mockFns.sendUniversityCode.mockResolvedValue('ok');
    const ref = mount(() => useUniversityVerification(onVerified));
    act(() => ref.current.setEmail('ana@tu-uni.mx'));
    await act(async () => ref.current.send());
    act(() => ref.current.setCode('12 34-567'));
    return ref;
  };

  it('no pide código con un correo incompleto y explica un dominio desconocido', async () => {
    const ref = mount(() => useUniversityVerification(onVerified));
    act(() => ref.current.setEmail('ana'));
    await act(async () => ref.current.send());
    expect(mockFns.sendUniversityCode).not.toHaveBeenCalled();
    mockFns.sendUniversityCode.mockResolvedValue('unknown_domain');
    act(() => ref.current.setEmail('ana@correo.com'));
    await act(async () => ref.current.send());
    expect(ref.current).toMatchObject({ step: 'email', error: expect.stringContaining('universidad de la lista') });
  });

  it('pasa al código, espera para reenviar y acepta solo 6 dígitos', async () => {
    const ref = await atCode();
    expect(ref.current).toMatchObject({ step: 'code', code: '123456', canConfirm: true });
    expect(ref.current.resendIn).toBeGreaterThan(40);
  });

  it('código incorrecto deja intentar otra vez; vencido o sin intentos pide uno nuevo', async () => {
    const ref = await atCode();
    mockFns.confirmUniversityCode.mockResolvedValueOnce({ status: 'wrong_code', attemptsLeft: 3 });
    await act(async () => ref.current.confirm());
    expect(ref.current.error).toBe('Ese código no es correcto. Te quedan 3 intentos.');
    expect(ref.current.canConfirm).toBe(true);
    for (const result of [{ status: 'expired' }, { status: 'wrong_code', attemptsLeft: 0 }]) {
      mockFns.confirmUniversityCode.mockResolvedValueOnce(result);
      await act(async () => ref.current.confirm());
      expect(ref.current.error).toContain('Pide uno nuevo.');
      expect(ref.current.canConfirm).toBe(false);
    }
  });

  it('avisa al verificar', async () => {
    const ref = await atCode();
    mockFns.confirmUniversityCode.mockResolvedValue({ status: 'ok', university: 'CETYS' });
    await act(async () => ref.current.confirm());
    expect(onVerified).toHaveBeenCalledWith('CETYS');
  });
});
