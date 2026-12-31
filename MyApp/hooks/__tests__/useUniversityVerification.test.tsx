import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockVerification: any = jest.fn();
const mockRequest: any = jest.fn();
const mockSend: any = jest.fn();
const mockConfirm: any = jest.fn();
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/universityService', () => ({
  getMyVerification: () => mockVerification(),
  getMyUniversityRequest: (...a: any[]) => mockRequest(...a),
  verifyWithAccountEmail: async () => ({ status: 'not_available' }),
  sendUniversityCode: (...a: any[]) => mockSend(...a),
  confirmUniversityCode: (...a: any[]) => mockConfirm(...a),
}));

import { useUniversityVerification } from '../useUniversityVerification';

const EMAIL = 'ana@cetys.edu.mx';
const NEW_EXPIRY = '2027-12-30T12:00:00Z';
const onVerified = jest.fn();
const onInReview = jest.fn();
let hook: ReturnType<typeof useUniversityVerification>;
let tree: TestRenderer.ReactTestRenderer;

function Harness() {
  hook = useUniversityVerification({ userId: 'u1', initialEmail: 'Ana@cetys.edu.mx', onVerified, onInReview });
  return null;
}

/** Pide el código, y el servidor contesta «expired» al confirmarlo. */
const confirmExpired = async (afterwards: () => void) => {
  await act(async () => { tree = TestRenderer.create(<Harness />); });
  await act(async () => { await hook.send(); });
  expect(hook.step).toBe('code');
  afterwards();
  await act(async () => { hook.code.setCode('123456'); });
  await act(async () => { await hook.code.confirm(); });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockVerification.mockReset().mockResolvedValue({ status: 'none' });
  mockRequest.mockReset().mockResolvedValue(null);
  mockSend.mockReset().mockResolvedValue('ok');
  mockConfirm.mockReset().mockResolvedValue({ status: 'expired' });
});
afterEach(() => {
  act(() => tree.unmount());
});

describe('useUniversityVerification: el código contó pero se perdió la respuesta', () => {
  it('al reintentar avisa que el correo quedó verificado', async () => {
    await confirmExpired(() =>
      mockVerification.mockResolvedValue({ status: 'verified', university: 'CETYS', email: EMAIL, expiresAt: NEW_EXPIRY })
    );
    expect(onVerified).toHaveBeenCalledWith({ university: 'CETYS', renewed: false, byCode: true });
    expect(hook.code.error).toBeNull();
  });

  it('reconoce una renovación porque cambió el vencimiento', async () => {
    mockVerification.mockResolvedValue({ status: 'expiring', university: 'CETYS', email: EMAIL, expiresAt: '2027-01-05T12:00:00Z' });
    await confirmExpired(() =>
      mockVerification.mockResolvedValue({ status: 'verified', university: 'CETYS', email: EMAIL, expiresAt: NEW_EXPIRY })
    );
    expect(onVerified).toHaveBeenCalledWith({ university: 'CETYS', renewed: true, byCode: true });
  });

  it('reconoce una solicitud que pasó a revisión', async () => {
    await confirmExpired(() => mockRequest.mockResolvedValue({ status: 'in_review', email: EMAIL }));
    expect(onInReview).toHaveBeenCalled();
    expect(onVerified).not.toHaveBeenCalled();
  });
});

describe('useUniversityVerification: el código sí venció', () => {
  it.each([
    ['sin verificación', { status: 'none' }],
    ['con la misma verificación de antes', { status: 'verified', university: 'CETYS', email: EMAIL, expiresAt: NEW_EXPIRY }],
    ['con otro correo verificado', { status: 'verified', university: 'UABC', email: 'ana@uabc.edu.mx', expiresAt: NEW_EXPIRY }],
  ])('%s pide uno nuevo', async (_name, current) => {
    mockVerification.mockResolvedValue(current);
    await confirmExpired(() => mockRequest.mockResolvedValue({ status: 'in_review', email: 'otro@uni.mx' }));
    expect(onVerified).not.toHaveBeenCalled();
    expect(onInReview).not.toHaveBeenCalled();
    expect(hook.code.error).toBe('Ese código ya venció. Pide uno nuevo.');
  });

  it('si no se pudo consultar, no dice que venció', async () => {
    await confirmExpired(() => mockVerification.mockRejectedValue(new Error('sin red')));
    expect(hook.code.error).toContain('Revisa tu conexión');
    expect(hook.code.canConfirm).toBe(true);
  });
});
