import React from 'react';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFns: Record<string, any> = {};
for (const name of ['listMyListings', 'setListingStatus', 'renewListing', 'deleteListing']) mockFns[name] = jest.fn();

jest.mock('../../services/housingService', () => ({
  listMyListings: (...a: any[]) => mockFns.listMyListings(...a),
  setListingStatus: (...a: any[]) => mockFns.setListingStatus(...a),
  renewListing: (...a: any[]) => mockFns.renewListing(...a),
  deleteListing: (...a: any[]) => mockFns.deleteListing(...a),
  HousingRuleError: class HousingRuleError extends Error {},
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { HousingRuleError } from '../../services/housingService';
import { useMyListings } from '../useMyListings';

let tree: TestRenderer.ReactTestRenderer;
function mount() {
  const ref = {} as { current: ReturnType<typeof useMyListings> };
  function Harness() {
    ref.current = useMyListings('u1');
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

type Action = Parameters<ReturnType<typeof useMyListings>['run']>[1];

const listing = (status: string, expiresAt = '2027-01-05T00:00:00+00:00') => ({ id: 'a', status, expiresAt });
const renewed = listing('active', '2027-01-31T00:00:00+00:00');

// Acción, operación del servicio, cómo estaba el anuncio y cómo queda si sí se guardó.
const cases: [Action, string, object[], object[]][] = [
  ['renew', 'renewListing', [listing('active')], [renewed]],
  ['republish', 'renewListing', [listing('active', '2026-12-01T00:00:00+00:00')], [renewed]],
  ['pause', 'setListingStatus', [listing('active')], [listing('paused')]],
  ['activate', 'setListingStatus', [listing('paused')], [listing('active')]],
  ['take', 'setListingStatus', [listing('active')], [listing('taken')]],
  ['delete', 'deleteListing', [listing('active')], []],
];

// La lista ya cargada y la operación que falla; después la base devuelve `after`.
async function failing(fn: string, before: object[], after: object[], error: Error = new Error('sin red')) {
  mockFns.listMyListings.mockResolvedValueOnce(before).mockResolvedValue(after);
  mockFns[fn].mockRejectedValue(error);
  const ref = mount();
  await act(async () => void (await ref.current.load()));
  return ref;
}

describe('useMyListings', () => {
  it.each(cases)('%s: si se perdió la respuesta pero sí se guardó, no es una falla', async (action, fn, before, after) => {
    const ref = await failing(fn, before, after);
    await act(async () => {
      await expect(ref.current.run('a', action)).resolves.toBeUndefined();
    });
    expect(ref.current).toMatchObject({ listings: after, busyId: null, error: null });
  });

  it.each(cases)('%s: si no se guardó, avisa y la lista queda al día', async (action, fn, before) => {
    // Otro cambio en la base, para comprobar que sí se volvió a leer.
    const after = [...before, { ...listing('paused'), id: 'b' }];
    const ref = await failing(fn, before, after);
    await act(async () => {
      await expect(ref.current.run('a', action)).rejects.toThrow('sin red');
    });
    expect(ref.current).toMatchObject({ listings: after, busyId: null });
  });

  it.each(cases)('%s: si no se pudo comprobar, sí avisa', async (action, fn, before) => {
    const ref = await failing(fn, before, []);
    mockFns.listMyListings.mockRejectedValue(new Error('sin lectura'));
    await act(async () => {
      await expect(ref.current.run('a', action)).rejects.toThrow('sin red');
    });
    expect(ref.current).toMatchObject({ listings: before, busyId: null });
    expect(ref.current.error).toContain('No pudimos cargar');
  });

  it('un rechazo de la base siempre es una falla', async () => {
    const error = new (HousingRuleError as unknown as new (message: string) => Error)('Ya tienes 3');
    const ref = await failing('setListingStatus', [listing('paused')], [listing('active')], error);
    await act(async () => {
      await expect(ref.current.run('a', 'activate')).rejects.toBe(error);
    });
    expect(ref.current.busyId).toBeNull();
  });

  it('renovar sin el anuncio leído antes no se da por guardado', async () => {
    mockFns.renewListing.mockRejectedValue(new Error('sin red'));
    mockFns.listMyListings.mockResolvedValue([renewed]);
    const ref = mount();
    await act(async () => {
      await expect(ref.current.run('a', 'renew')).rejects.toThrow('sin red');
    });
  });

  it('compara el vencimiento como fecha, no como texto', async () => {
    // El mismo instante escrito con otro huso.
    const ref = await failing('renewListing', [listing('active')], [listing('active', '2027-01-05T01:00:00+01:00')]);
    await act(async () => {
      await expect(ref.current.run('a', 'renew')).rejects.toThrow('sin red');
    });
  });

  it('usa lo último leído aunque `run` venga de un render anterior', async () => {
    mockFns.listMyListings
      .mockResolvedValueOnce([listing('active', '2026-12-01T00:00:00+00:00')])
      .mockResolvedValue([renewed]);
    mockFns.renewListing.mockRejectedValue(new Error('sin red'));
    const ref = mount();
    const { run } = ref.current;
    await act(async () => void (await ref.current.load()));
    await act(async () => {
      await expect(run('a', 'republish')).resolves.toBeUndefined();
    });
  });
});
