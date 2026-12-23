import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const mockRpc: any = jest.fn();
jest.mock('../supabase/client', () => ({ supabase: { rpc: (...a: any[]) => mockRpc(...a) } }));
jest.mock('../monitoring', () => ({ logError: jest.fn() }));

import { Suggestion, getSuggestions, suggestionReasons, suggestionSummary } from '../suggestionService';

const person = (extra: Partial<Suggestion>): Suggestion => ({
  id: 'p', name: 'Ana', originState: 'Sonora', sameCampus: false, sameState: false, sharedInterests: [], ...extra,
});

beforeEach(() => mockRpc.mockReset());

describe('getSuggestions', () => {
  it('conserva el orden de la base y convierte nulos', async () => {
    const row = {
      name: 'x', photo_url: null, university: null, origin_state: null,
      same_campus: true, same_state: false, shared_interests: ['arte'], score: 4,
    };
    mockRpc.mockResolvedValue({ data: [{ ...row, id: 'b' }, { ...row, id: 'a' }], error: null });
    const result = await getSuggestions(5);
    expect(mockRpc).toHaveBeenCalledWith('suggest_people', { p_limit: 5 });
    expect(result.map((s) => s.id)).toEqual(['b', 'a']);
    expect(result[0]).toMatchObject({ photo: undefined, originState: undefined, sharedInterests: ['arte'] });
  });

  it('propaga el error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('red') });
    await expect(getSuggestions()).rejects.toThrow('red');
  });
});

describe('motivos', () => {
  it.each([
    [{ sameCampus: true, sameState: true }, 'De tu campus y también es de Sonora'],
    [{ sameCampus: true, sharedInterests: ['arte'] }, 'De tu campus. En común: arte'],
    [{ sameState: true }, 'También es de Sonora'],
    [{ sharedInterests: ['arte', 'música', 'viajes'] }, 'En común: arte y música'],
  ])('resumen %#', (extra, text) => {
    expect(suggestionSummary(person(extra))).toBe(text);
  });

  it('no menciona el estado si no es el mismo', () => {
    expect(suggestionReasons(person({ sameCampus: true, sharedInterests: ['arte'] }))).toEqual(['Mismo campus', 'Arte']);
  });
});
