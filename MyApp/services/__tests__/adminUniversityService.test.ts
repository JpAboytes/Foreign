import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
jest.mock('../supabase/client', () => {
  const { sharedMock } = jest.requireActual<typeof import('../../test-utils/supabaseMock')>('../../test-utils/supabaseMock');
  return { supabase: { ...sharedMock.client, rpc: (...a: any[]) => mockRpc(...a) } };
});

import { sharedMock } from '../../test-utils/supabaseMock';
import {
  addUniversityDomain, approveUniversityRequest, listAdminUniversities, listUniversityRequests, rejectUniversityRequest,
} from '../adminUniversityService';

beforeEach(() => {
  mockRpc.mockReset();
  sharedMock.calls.length = 0;
});

it('lee solo las solicitudes en revisión y nunca pide el correo', async () => {
  sharedMock.queue('university_requests', [
    { id: 'r1', name: 'UCA', campus: 'Ensenada', city: 'Ensenada', state: 'Baja California', email_domain: 'uca.mx', created_at: 't', profile: { campus_id: 'c1' } },
  ]);
  expect(await listUniversityRequests()).toEqual([
    { id: 'r1', name: 'UCA', campus: 'Ensenada', city: 'Ensenada', state: 'Baja California', domain: 'uca.mx', createdAt: 't', hasCampus: true },
  ]);
  const ops = sharedMock.calls[0]!.ops;
  expect(ops).toContainEqual(['eq', ['status', 'in_review']]);
  expect(String(ops[0]![1][0]).split(', ')).not.toContain('email');
});

it('arma cada universidad con sus campus activos y sus dominios', async () => {
  const place = { city: 'CDMX', state: 'Ciudad de México' };
  sharedMock.queue('universities', [
    { short_name: 'IPN', name: 'Politécnico', campuses: [
      { id: '1', campus: 'Zacatenco', ...place, is_active: true },
      { id: '2', campus: 'Cerrado', ...place, is_active: false },
    ] },
    { short_name: 'UABC', name: 'Autónoma', campuses: [] },
  ]);
  mockRpc.mockResolvedValue({ data: [{ domain: 'ipn.mx', university: 'IPN', verified_count: 42 }], error: null });
  expect(await listAdminUniversities()).toEqual([
    { shortName: 'IPN', name: 'Politécnico', campuses: [{ id: '1', campus: 'Zacatenco', ...place }], domains: [{ domain: 'ipn.mx', verifiedCount: 42 }] },
    { shortName: 'UABC', name: 'Autónoma', campuses: [], domains: [] },
  ]);
});

it('unir no manda nombre; así el servidor no crea otra universidad', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'ok', university: 'IPN' }, error: null });
  await approveUniversityRequest({ requestId: 'r1', shortName: 'IPN', campuses: [] });
  expect(mockRpc).toHaveBeenCalledWith('approve_university_request', { p_request_id: 'r1', p_short_name: 'IPN', p_campuses: [] });
});

it('un error del servidor al rechazar se lanza', async () => {
  mockRpc.mockResolvedValue({ data: null, error: new Error('sin red') });
  await expect(rejectUniversityRequest('r1', 'x')).rejects.toThrow('sin red');
});

describe('addUniversityDomain', () => {
  it('distingue un dominio personal', async () => {
    sharedMock.queue('university_domains', null, { code: '23514', hint: 'personal_domain' });
    expect(await addUniversityDomain('gmail.com', 'IPN')).toEqual({ status: 'personal' });
  });
  it('dice de quién es un dominio ocupado', async () => {
    sharedMock.queue('university_domains', null, { code: '23505' });
    sharedMock.queue('university_domains', { university: 'UABC' });
    expect(await addUniversityDomain('uabc.edu.mx', 'IPN')).toEqual({ status: 'taken', university: 'UABC' });
  });
  it('si ya era de esa universidad, el intento anterior sí llegó', async () => {
    sharedMock.queue('university_domains', null, { code: '23505' });
    sharedMock.queue('university_domains', { university: 'IPN' });
    expect(await addUniversityDomain('ipn.mx', 'IPN')).toEqual({ status: 'ok' });
  });
  it('lanza cualquier otro error', async () => {
    sharedMock.queue('university_domains', null, { code: '42501' });
    await expect(addUniversityDomain('ipn.mx', 'IPN')).rejects.toEqual({ code: '42501' });
  });
});
