import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockGetMentors: any = jest.fn();
const mockByUni: any = jest.fn();
jest.mock('../../services/mentorService', () => ({
  getMentors: (...a: any[]) => mockGetMentors(...a),
  getMentorsByUniversity: (...a: any[]) => mockByUni(...a),
}));

const mockBlocked: { ids: string[]; ready: boolean } = { ids: [], ready: true };
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));
jest.mock('../useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: mockBlocked.ids, ready: mockBlocked.ready }) }));
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));

import { useMentors } from '../useMentors';

async function mount(university?: string) {
  const ref: { current: ReturnType<typeof useMentors> | null } = { current: null };
  function Harness() {
    ref.current = useMentors(university);
    return null;
  }
  await act(async () => {
    TestRenderer.create(<Harness />);
  });
  return ref;
}

describe('useMentors: error y reintento', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('expone el error en es-MX y reload lo limpia al recuperarse', async () => {
    mockGetMentors.mockRejectedValueOnce(new Error('boom'));
    const ref = await mount();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar los mentores.');

    mockGetMentors.mockResolvedValue([{ uid: 'm1', name: 'Ana' }]);
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.mentors).toHaveLength(1);
  });
});

describe('useMentors: bloqueados y filtros', () => {
  beforeEach(() => {
    mockBlocked.ids = [];
    mockBlocked.ready = true;
    mockGetMentors.mockReset().mockResolvedValue([{ uid: 'm1', name: 'Ana' }, { uid: 'm2', name: 'Beto', topics: ['Becas'] }]);
    mockByUni.mockReset().mockResolvedValue([{ uid: 'm1', name: 'Ana' }]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  const uids = (ref: Awaited<ReturnType<typeof mount>>) => ref.current!.mentors.map((m) => m.uid);

  it('no muestra a mentores bloqueados', async () => {
    mockBlocked.ids = ['m1'];
    expect(uids(await mount())).toEqual(['m2']);
  });

  it('sigue cargando hasta conocer los bloqueos', async () => {
    mockBlocked.ready = false;
    expect((await mount()).current!.loading).toBe(true);
  });

  it('busca por nombre o tema', async () => {
    const ref = await mount();
    act(() => ref.current!.updateFilter({ searchTerm: ' becas ' }));
    expect(uids(ref)).toEqual(['m2']);
  });

  it('la búsqueda no distingue acentos', async () => {
    mockGetMentors.mockResolvedValue([{ uid: 'm1', name: 'José' }, { uid: 'm2', name: 'Beto', topics: ['Física'] }]);
    const ref = await mount();
    act(() => ref.current!.updateFilter({ searchTerm: 'jose ' }));
    expect(uids(ref)).toEqual(['m1']);
    act(() => ref.current!.updateFilter({ searchTerm: 'fisica' }));
    expect(uids(ref)).toEqual(['m2']);
  });

  it('la respuesta tardía del filtro anterior no reemplaza a la actual', async () => {
    let resolveUni!: (list: unknown[]) => void;
    mockByUni.mockReturnValue(new Promise((r) => { resolveUni = r; }));
    const ref = await mount('CETYS');
    await act(async () => { ref.current!.updateFilter({ university: null }); });
    expect(uids(ref)).toEqual(['m1', 'm2']);
    await act(async () => { resolveUni([{ uid: 'm1', name: 'Ana' }]); });
    expect(uids(ref)).toEqual(['m1', 'm2']);
  });

  it('si falla el filtro nuevo, no deja la lista del anterior', async () => {
    const ref = await mount();
    mockByUni.mockRejectedValue(new Error('red'));
    await act(async () => { ref.current!.updateFilter({ university: 'CETYS' }); });
    expect(uids(ref)).toEqual([]);
    expect(ref.current!.error).toBe('No pudimos cargar los mentores.');
  });
});
