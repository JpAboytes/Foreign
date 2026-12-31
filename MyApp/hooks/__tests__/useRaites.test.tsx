import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFns: Record<string, any> = {};
for (const name of [
  'getMyVerification', 'getMyUniversityRequest', 'verifyWithAccountEmail', 'sendUniversityCode', 'confirmUniversityCode',
  'listAvailableRaites', 'listMyRaites',
  'getRaiteDetail', 'requestSeat', 'respondToSeat', 'cancelSeat', 'cancelRaite', 'hasConfirmedAdult', 'hasSeenRaiteTips', 'confirmAdult', 'markRaiteTipsSeen',
  'getBlockedIds',
]) mockFns[name] = jest.fn();

// Declaración y no constante: los jest.mock corren antes que el resto del archivo.
function mockPick(...names: string[]) {
  return Object.fromEntries(names.map((name) => [name, (...a: any[]) => mockFns[name](...a)]));
}
jest.mock('../../services/universityService', () =>
  mockPick('getMyVerification', 'getMyUniversityRequest', 'verifyWithAccountEmail', 'sendUniversityCode', 'confirmUniversityCode'));
jest.mock('expo-router', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]) }));
jest.mock('../../services/raiteTripService', () =>
  mockPick(
    'listAvailableRaites', 'listMyRaites', 'getRaiteDetail', 'requestSeat', 'respondToSeat', 'cancelSeat', 'cancelRaite',
  ));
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
  mockFns.getMyUniversityRequest.mockResolvedValue(null);
});

// Detiene la cuenta regresiva para reenviar el código.
afterEach(() => {
  act(() => tree.unmount());
});

describe('useRaites', () => {
  it('sin verificar no pide raites', async () => {
    mockFns.getMyVerification.mockResolvedValue({ status: 'none' });
    mockFns.getMyUniversityRequest.mockResolvedValue({ status: 'in_review', email: 'ana@nueva.mx' });
    const ref = mount(() => useRaites('u1'));
    await act(async () => ref.current.load());
    expect(ref.current).toMatchObject({
      university: null, loading: false, error: null, request: { email: 'ana@nueva.mx' },
    });
    expect(mockFns.listAvailableRaites).not.toHaveBeenCalled();
  });

  it.each(['expired', 'domain_removed'])('con la verificación %s conserva los propios y los lugares aceptados', async (status) => {
    mockFns.getMyVerification.mockResolvedValue({ status, university: 'CETYS' });
    const mine = [{ seat: null }, { seat: 'accepted' }, { seat: 'pending' }, { seat: 'rejected' }];
    mockFns.listMyRaites.mockResolvedValue(mine);
    const ref = mount(() => useRaites('u1'));
    await act(async () => ref.current.load());
    expect(ref.current).toMatchObject({ university: null, verification: { status }, available: [] });
    expect(ref.current.mine).toEqual([{ seat: null }, { seat: 'accepted' }]);
    expect(mockFns.listAvailableRaites).not.toHaveBeenCalled();
  });

  it('quita los de personas bloqueadas y se recupera de un error', async () => {
    mockFns.getMyVerification
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValue({ status: 'expiring', university: 'CETYS' });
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
    await act(async () => void (await ref.current.load()));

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

  // Lo que quedó en la base aunque la respuesta se perdiera, y la operación que lo deja así.
  type Detail = ReturnType<typeof useRaiteDetail>;
  const trip = { status: 'active' };
  const saved: [string, string, object, (raite: Detail) => Promise<void>][] = [
    ['pedir lugar', 'requestSeat', { trip, mySeat: 'pending', seats: [] }, (raite) => raite.request()],
    ['aceptar', 'respondToSeat', { trip, mySeat: null, seats: [{ passenger: { id: 'p' }, status: 'accepted' }] }, (raite) => raite.respond('p', true)],
    ['rechazar', 'respondToSeat', { trip, mySeat: null, seats: [{ passenger: { id: 'p' }, status: 'rejected' }] }, (raite) => raite.respond('p', false)],
    ['cancelar mi lugar', 'cancelSeat', { trip, mySeat: 'cancelled', seats: [] }, (raite) => raite.cancelMySeat()],
    ['cancelar el raite', 'cancelRaite', { trip: { status: 'cancelled' }, mySeat: null, seats: [] }, (raite) => raite.cancelTrip()],
  ];

  it.each(saved)('%s: si se perdió la respuesta pero sí se guardó, no es una falla', async (_name, fn, after, operate) => {
    mockFns[fn].mockRejectedValue(new Error('sin red'));
    mockFns.getRaiteDetail.mockResolvedValue(after);
    const ref = mount(() => useRaiteDetail('r1', 'u1'));
    await act(async () => {
      await expect(operate(ref.current)).resolves.toBeUndefined();
    });
    expect(ref.current).toMatchObject({ detail: after, busy: false });
  });

  it.each(saved)('%s: si no se pudo comprobar, sí avisa', async (_name, fn, _after, operate) => {
    mockFns[fn].mockRejectedValue(new Error('sin red'));
    mockFns.getRaiteDetail.mockRejectedValue(new Error('sin red'));
    const ref = mount(() => useRaiteDetail('r1', 'u1'));
    await act(async () => {
      await expect(operate(ref.current)).rejects.toThrow('sin red');
    });
    expect(ref.current.busy).toBe(false);
  });

  it('aceptar a quien ya se había rechazado sí es una falla', async () => {
    mockFns.respondToSeat.mockRejectedValue(new Error('not_pending'));
    mockFns.getRaiteDetail.mockResolvedValue({ trip, mySeat: null, seats: [{ passenger: { id: 'p' }, status: 'rejected' }] });
    const ref = mount(() => useRaiteDetail('r1', 'u1'));
    await act(async () => {
      await expect(ref.current.respond('p', true)).rejects.toThrow('not_pending');
    });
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
  const onInReview = jest.fn();
  const open = async (verification: any = { status: 'none' }, accountEmail?: string) => {
    mockFns.getMyVerification.mockResolvedValue(verification);
    const ref = mount(() => useUniversityVerification({ userId: 'u1', accountEmail, onVerified, onInReview }));
    await act(async () => {});
    return ref;
  };
  const sendTo = async (ref: { current: ReturnType<typeof useUniversityVerification> }, email: string) => {
    act(() => ref.current.setEmail(email));
    await act(async () => ref.current.send());
  };
  const atCode = async (verification?: any) => {
    mockFns.sendUniversityCode.mockResolvedValue('ok');
    const ref = await open(verification);
    await sendTo(ref, 'ana@tu-uni.mx');
    act(() => ref.current.code.setCode('12 34-567'));
    return ref;
  };

  beforeEach(() => {
    onVerified.mockReset();
    onInReview.mockReset();
  });

  it('no pide código con un correo incompleto y distingue un dominio nuevo de uno personal', async () => {
    const ref = await open();
    await sendTo(ref, 'ana');
    expect(mockFns.sendUniversityCode).not.toHaveBeenCalled();
    mockFns.sendUniversityCode.mockResolvedValue('unknown_domain');
    await sendTo(ref, 'ana@Gmail.com');
    expect(ref.current).toMatchObject({ step: 'email', emailError: expect.stringContaining('personal') });
    await sendTo(ref, 'ana@nueva.mx');
    expect(ref.current).toMatchObject({ step: 'unknown', domain: 'nueva.mx', emailError: null });
    mockFns.sendUniversityCode.mockResolvedValue('daily_limit');
    await sendTo(ref, 'ana@nueva.mx');
    expect(ref.current).toMatchObject({ step: 'email', emailError: expect.stringContaining('mañana') });
  });

  it('pasa al código, espera para reenviar y acepta solo 6 dígitos', async () => {
    const ref = await atCode();
    expect(ref.current.step).toBe('code');
    expect(ref.current.code).toMatchObject({ code: '123456', canConfirm: true });
    expect(ref.current.code.resendIn).toBeGreaterThan(40);
  });

  it('código incorrecto deja intentar otra vez; vencido o sin intentos pide uno nuevo', async () => {
    const ref = await atCode();
    mockFns.confirmUniversityCode.mockResolvedValueOnce({ status: 'wrong_code', attemptsLeft: 3 });
    await act(async () => ref.current.code.confirm());
    expect(ref.current.code.error).toBe('Ese código no es correcto. Te quedan 3 intentos.');
    expect(ref.current.code.canConfirm).toBe(true);
    for (const result of [{ status: 'expired' }, { status: 'wrong_code', attemptsLeft: 0 }]) {
      mockFns.confirmUniversityCode.mockResolvedValueOnce(result);
      await act(async () => ref.current.code.confirm());
      expect(ref.current.code.error).toContain('Pide uno nuevo.');
      expect(ref.current.code.canConfirm).toBe(false);
    }
  });

  it('avisa al verificar, y si el correo era el mismo dice que se renovó', async () => {
    mockFns.confirmUniversityCode.mockResolvedValue({ status: 'ok', university: 'CETYS' });
    let ref = await atCode();
    await act(async () => ref.current.code.confirm());
    expect(onVerified).toHaveBeenLastCalledWith({ university: 'CETYS', renewed: false, byCode: true });
    act(() => tree.unmount());
    ref = await atCode({ status: 'expired', university: 'CETYS', email: 'ana@tu-uni.mx' });
    await act(async () => ref.current.code.confirm());
    expect(onVerified).toHaveBeenLastCalledWith({ university: 'CETYS', renewed: true, byCode: true });
  });

  it('con el correo de la cuenta ya confirmado no manda código', async () => {
    mockFns.verifyWithAccountEmail.mockResolvedValue({ status: 'ok', university: 'CETYS' });
    const ref = await open(undefined, 'Ana@tu-uni.mx');
    await sendTo(ref, 'ana@tu-uni.mx');
    expect(onVerified).toHaveBeenCalledWith({ university: 'CETYS', renewed: false, byCode: false });
    mockFns.verifyWithAccountEmail.mockResolvedValue({ status: 'not_available' });
    mockFns.sendUniversityCode.mockResolvedValue('ok');
    await act(async () => ref.current.send());
    expect(ref.current.step).toBe('code');
  });

  it('por vencer empieza en el estado y renueva con el mismo correo', async () => {
    mockFns.sendUniversityCode.mockResolvedValue('ok');
    const ref = await open(
      { status: 'expiring', university: 'CETYS', email: 'ana@tu-uni.mx', expiresAt: '2027-01-01' },
      'ana@tu-uni.mx',
    );
    expect(ref.current.step).toBe('status');
    await act(async () => ref.current.renew());
    // Aunque sea el correo de la cuenta: sin código no serían 12 meses completos.
    expect(mockFns.verifyWithAccountEmail).not.toHaveBeenCalled();
    expect(mockFns.sendUniversityCode).toHaveBeenCalledWith('ana@tu-uni.mx');
    expect(ref.current.step).toBe('code');
  });
});
