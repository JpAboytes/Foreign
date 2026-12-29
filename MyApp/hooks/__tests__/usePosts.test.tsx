import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockByUni: any = jest.fn();
const mockByFriends: any = jest.fn();
const mockFriendIds: any = jest.fn();
const mockBlocked: any = jest.fn();

jest.mock('../../services/postService', () => ({
  getPostsByUniversity: (...a: any[]) => mockByUni(...a),
  getPostsByFriends: (...a: any[]) => mockByFriends(...a),
}));
jest.mock('../../services/profileService', () => ({ getFriendIds: (...a: any[]) => mockFriendIds(...a) }));
jest.mock('../../services/moderationService', () => ({ getBlockedIds: (...a: any[]) => mockBlocked(...a) }));
jest.mock('../../services/userService', () => ({}));

import { usePosts } from '../usePosts';

const user: any = { uid: 'u1', university: 'UNAM' };

function mount() {
  const ref: { current: ReturnType<typeof usePosts> | null } = { current: null };
  function Harness() {
    ref.current = usePosts(user);
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  return ref;
}

describe('usePosts: loading, error y reintento', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFriendIds.mockResolvedValue([]);
    mockBlocked.mockResolvedValue([]);
    mockByFriends.mockResolvedValue([]);
  });

  it('está en loading hasta la primera carga y luego muestra los datos', async () => {
    mockByUni.mockResolvedValue([{ id: 'p1', userId: 'a' }]);
    const ref = mount();
    expect(ref.current!.loading).toBe(true);
    await act(async () => {
      await ref.current!.fetchPosts();
    });
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.posts).toHaveLength(1);
  });

  it('expone el error en es-MX y lo limpia al reintentar', async () => {
    mockByUni.mockRejectedValueOnce(new Error('boom'));
    const ref = mount();
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar las postales.');

    mockByUni.mockResolvedValue([{ id: 'p1', userId: 'a' }]);
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.posts).toHaveLength(1);
  });

  it('junta uni, amigos y propias sin repetir, de la más nueva a la más vieja y sin bloqueados', async () => {
    const post = (id: string, userId: string, createdAt: string) => ({ id, userId, createdAt });
    mockFriendIds.mockResolvedValue(['b']);
    mockBlocked.mockResolvedValue(['x']);
    mockByUni.mockResolvedValue([post('p3', 'b', '2026-12-23T10:00:00Z'), post('p2', 'x', '2026-12-22T10:00:00Z')]);
    mockByFriends.mockResolvedValue([post('p4', 'u1', '2026-12-24T10:00:00Z'), post('p3', 'b', '2026-12-23T10:00:00Z')]);
    const ref = mount();
    await act(async () => {
      await ref.current!.fetchPosts();
    });
    expect(mockByFriends).toHaveBeenLastCalledWith(['b', 'u1']);
    expect(ref.current!.posts.map((p) => p.id)).toEqual(['p4', 'p3']);
  });

  it('una carga vieja que llega tarde no regresa a quien se acaba de bloquear', async () => {
    let answerOld: (posts: unknown) => void = () => {};
    mockByUni.mockReturnValueOnce(new Promise((resolve) => { answerOld = resolve; }));
    const ref = mount();
    let old: Promise<void> = Promise.resolve();
    act(() => { old = ref.current!.fetchPosts(); });

    mockBlocked.mockResolvedValue(['a']);
    mockByUni.mockResolvedValue([{ id: 'p1', userId: 'a' }, { id: 'p2', userId: 'b' }]);
    await act(async () => { await ref.current!.fetchPosts(); });
    await act(async () => {
      answerOld([{ id: 'p1', userId: 'a' }, { id: 'p2', userId: 'b' }]);
      await old;
    });
    expect(ref.current!.posts.map((p) => p.id)).toEqual(['p2']);
  });

  it('el error de una carga vieja no tapa las postales que ya llegaron', async () => {
    let failOld: (error: Error) => void = () => {};
    mockByUni.mockReturnValueOnce(new Promise((_, reject) => { failOld = reject; }));
    const ref = mount();
    let old: Promise<void> = Promise.resolve();
    act(() => { old = ref.current!.fetchPosts(); });
    mockByUni.mockResolvedValue([{ id: 'p1', userId: 'a' }]);
    await act(async () => { await ref.current!.fetchPosts(); });
    await act(async () => { failOld(new Error('sin red')); await old; });
    expect(ref.current).toMatchObject({ error: null, loading: false, posts: [{ id: 'p1' }] });
  });
});
