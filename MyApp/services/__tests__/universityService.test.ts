import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { sharedMock as mock } from '../../test-utils/supabaseMock';

const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
const mockInvoke = jest.fn<(...a: any[]) => Promise<any>>();
jest.mock('../supabase/client', () => {
  const { client } = require('../../test-utils/supabaseMock').sharedMock;
  return {
    supabase: {
      ...client,
      rpc: (...a: any[]) => mockRpc(...a),
      functions: { invoke: (...a: any[]) => mockInvoke(...a) },
    },
  };
});

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  confirmUniversityCode, getMyUniversityRequest, getMyVerification, sendUniversityCode, submitUniversityRequest,
} from '../universityService';

const input = { name: 'Universidad Costa Azul', campus: 'Ensenada', city: 'Ensenada', state: 'Baja California', email: null };

beforeEach(() => {
  mock.calls.length = 0;
  mockRpc.mockReset();
  mockInvoke.mockReset();
});

describe('universityService', () => {
  it('sin correo no manda el parámetro, y traduce un campus que ya existe', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'campus_exists', campus_id: 'c1', university: 'UCA' }, error: null });
    expect(await submitUniversityRequest(input)).toEqual({ status: 'campus_exists', campusId: 'c1', university: 'UCA' });
    expect(mockRpc.mock.calls[0][1]).not.toHaveProperty('p_email');
    await submitUniversityRequest({ ...input, email: 'ana@uca.mx' });
    expect(mockRpc.mock.calls[1][1]).toMatchObject({ p_email: 'ana@uca.mx' });
  });

  it('convierte el rechazo del filtro del servidor', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'P0001', hint: 'objectionable_content' } });
    await expect(submitUniversityRequest(input)).rejects.toBeInstanceOf(ObjectionableContentError);
  });

  it('distingue la solicitud que pasó a revisión del correo verificado', async () => {
    mockRpc.mockResolvedValueOnce({ data: { status: 'in_review', request_id: 'r1' }, error: null });
    expect(await confirmUniversityCode('123456')).toEqual({ status: 'in_review' });
    mockRpc.mockResolvedValueOnce({ data: { status: 'ok', university: 'UCA', request_id: 'r1' }, error: null });
    expect(await confirmUniversityCode('123456')).toEqual({ status: 'ok', university: 'UCA', requestId: 'r1' });
  });

  it('lee el tope diario del cuerpo de la respuesta', async () => {
    mockInvoke.mockResolvedValue({ error: { context: { json: async () => ({ status: 'daily_limit' }) } } });
    expect(await sendUniversityCode('ana@uca.mx')).toBe('daily_limit');
  });

  it('pide solo mi última solicitud', async () => {
    mock.queue('university_requests', null);
    expect(await getMyUniversityRequest('u1')).toBeNull();
    expect(mock.calls[0].ops).toEqual(expect.arrayContaining([['eq', ['user_id', 'u1']], ['limit', [1]]]));
  });

  it('traduce la verificación', async () => {
    mockRpc.mockResolvedValue({ data: { status: 'expired', university: 'UCA', email: 'a@uca.mx', expires_at: '2027-01-01' }, error: null });
    expect(await getMyVerification()).toEqual({ status: 'expired', university: 'UCA', email: 'a@uca.mx', expiresAt: '2027-01-01' });
  });
});
