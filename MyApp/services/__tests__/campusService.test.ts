import { describe, it, expect, jest } from '@jest/globals';

jest.mock('../supabase/client', () => ({ supabase: require('../../test-utils/supabaseMock').sharedMock.client }));
jest.mock('../monitoring', () => ({ logError: jest.fn() }));

import { sharedMock } from '../../test-utils/supabaseMock';
import { campusLabel, getActiveCampuses } from '../campusService';

const row = {
  id: 'c1', university: 'CETYS Universidad', short_name: 'CETYS', campus: 'Mexicali',
  city: 'Mexicali', state: 'Baja California', latitude: 32.65, longitude: -115.41,
};

describe('getActiveCampuses', () => {
  it('lee de la base solo los campus activos', async () => {
    sharedMock.queue('campuses', [row]);
    const [campus] = await getActiveCampuses();
    expect(campus).toMatchObject({ id: 'c1', shortName: 'CETYS', latitude: 32.65 });
    expect(campusLabel(campus)).toBe('CETYS, Mexicali');
    const call = sharedMock.calls.find((c) => c.table === 'campuses')!;
    expect(call.ops).toContainEqual(['eq', ['is_active', true]]);
  });

  it('propaga el error', async () => {
    sharedMock.queue('campuses', null, new Error('red'));
    await expect(getActiveCampuses()).rejects.toThrow('red');
  });
});
