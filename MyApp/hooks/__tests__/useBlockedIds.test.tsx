import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockGet: any = jest.fn();
const mockFocus: { current: () => void } = { current: () => {} };
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: any) => {
    mockFocus.current = cb;
    require('react').useEffect(cb, [cb]);
  },
}));
jest.mock('../../services/moderationService', () => ({ getBlockedIds: (...a: any[]) => mockGet(...a) }));

import { useBlockedIds } from '../useBlockedIds';

const ref: { current: ReturnType<typeof useBlockedIds> } = { current: null as any };
function Harness({ userId }: { userId: string | null }) {
  ref.current = useBlockedIds(userId);
  return null;
}
const mount = async (userId: string | null = 'yo') => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(<Harness userId={userId} />); });
  return tree;
};

beforeEach(() => {
  mockGet.mockReset().mockResolvedValue(['b1']);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useBlockedIds', () => {
  it('vuelve a leer los bloqueos al regresar a la pantalla', async () => {
    await mount();
    expect(ref.current.blockedIds).toEqual(['b1']);
    mockGet.mockResolvedValue(['b1', 'b2']);
    await act(async () => { mockFocus.current(); });
    expect(ref.current.blockedIds).toEqual(['b1', 'b2']);
  });

  it('una lectura anterior al bloqueo no lo deshace', async () => {
    let resolve!: (ids: string[]) => void;
    mockGet.mockReturnValue(new Promise((r) => { resolve = r; }));
    await mount();
    act(() => ref.current.addBlocked('b9'));
    await act(async () => { resolve(['b1']); });
    expect(ref.current.blockedIds).toEqual(['b1', 'b9']);
  });

  it('queda listo al terminar la primera lectura, aunque falle', async () => {
    let reject!: (e: Error) => void;
    mockGet.mockReturnValue(new Promise((_, r) => { reject = r; }));
    await mount();
    expect(ref.current.ready).toBe(false);
    await act(async () => { reject(new Error('red')); });
    expect(ref.current.ready).toBe(true);
  });

  it('no queda listo hasta leer los bloqueos de la cuenta que acaba de entrar', async () => {
    const tree = await mount(null);
    expect(ref.current.ready).toBe(true);
    let resolve!: (ids: string[]) => void;
    mockGet.mockReturnValue(new Promise((r) => { resolve = r; }));
    await act(async () => { tree.update(<Harness userId="yo" />); });
    expect(ref.current.ready).toBe(false);
    await act(async () => { resolve(['b1']); });
    expect(ref.current).toMatchObject({ ready: true, blockedIds: ['b1'] });
  });

  it('al cambiar de cuenta, la respuesta tardía de la anterior no cuenta', async () => {
    let resolveA!: (ids: string[]) => void;
    mockGet.mockReturnValueOnce(new Promise((r) => { resolveA = r; }));
    const tree = await mount('a');
    mockGet.mockResolvedValueOnce(['b2']);
    await act(async () => { tree.update(<Harness userId="b" />); });
    await act(async () => { resolveA(['a1']); });
    expect(ref.current).toMatchObject({ ready: true, blockedIds: ['b2'] });
  });

  it('si falla la lectura de la cuenta nueva, no usa los bloqueos de la anterior', async () => {
    const tree = await mount('a');
    mockGet.mockRejectedValueOnce(new Error('red'));
    await act(async () => { tree.update(<Harness userId="b" />); });
    expect(ref.current).toMatchObject({ ready: true, blockedIds: [] });
  });

  it('al reenfocar durante la primera lectura, espera a la última', async () => {
    const resolvers: ((ids: string[]) => void)[] = [];
    mockGet.mockImplementation(() => new Promise((r) => { resolvers.push(r); }));
    await mount();
    await act(async () => { mockFocus.current(); });
    await act(async () => { resolvers[0]([]); });
    expect(ref.current.ready).toBe(false);
    await act(async () => { resolvers[1](['b1']); });
    expect(ref.current).toMatchObject({ ready: true, blockedIds: ['b1'] });
  });

  it('al regresar a una cuenta anterior, vuelve a esperar sus bloqueos', async () => {
    const tree = await mount('a');
    mockGet.mockReturnValue(new Promise(() => {}));
    await act(async () => { tree.update(<Harness userId="b" />); });
    await act(async () => { tree.update(<Harness userId="a" />); });
    expect(ref.current).toMatchObject({ ready: false, blockedIds: [] });
  });

  it('conserva la lista si la lectura falla y la vacía sin sesión', async () => {
    const tree = await mount();
    mockGet.mockRejectedValueOnce(new Error('red'));
    await act(async () => { mockFocus.current(); });
    expect(ref.current.blockedIds).toEqual(['b1']);
    await act(async () => { tree.update(<Harness userId={null} />); });
    expect(ref.current.blockedIds).toEqual([]);
  });
});
