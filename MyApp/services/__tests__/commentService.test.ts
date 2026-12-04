import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any } = { data: null, error: null };
const mockCalls: { m: string; a: any[] }[] = [];

jest.mock('../supabase/client', () => {
  const chain: any = {};
  for (const m of ['from', 'select', 'insert', 'delete', 'eq', 'in', 'order', 'limit']) {
    chain[m] = (...a: any[]) => {
      mockCalls.push({ m, a });
      return chain;
    };
  }
  chain.single = (...a: any[]) => {
    mockCalls.push({ m: 'single', a });
    return Promise.resolve(mockResult);
  };
  chain.maybeSingle = (...a: any[]) => {
    mockCalls.push({ m: 'maybeSingle', a });
    return Promise.resolve(mockResult);
  };
  chain.then = (res: any, rej: any) => Promise.resolve(mockResult).then(res, rej);
  return { supabase: chain };
});

const callsOf = (m: string) => mockCalls.filter((c) => c.m === m).map((c) => c.a);
import { ObjectionableContentError } from '../../utils/contentFilter';
import { getPostComments, addComment, deleteComment } from '../commentService';

const crow = (id: string, uid: string, over: any = {}) => ({
  id,
  text: `t-${id}`,
  created_at: '2026-11-01',
  author: { id: uid, name: 'Ana', photo_url: 'http://x/a.jpg' },
  ...over,
});

describe('commentService', () => {
  beforeEach(() => {
    mockResult = { data: null, error: null };
    mockCalls.length = 0;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('getPostComments consulta comments por post, más recientes primero, y mapea', async () => {
    mockResult = { data: [crow('c1', 'u1')], error: null };
    const res = await getPostComments('p1');
    expect(callsOf('from')).toEqual([['comments']]);
    expect(callsOf('select')[0][0]).toContain('profiles!comments_user_id_fkey');
    expect(callsOf('eq')).toEqual([['post_id', 'p1']]);
    expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
    expect(res).toEqual([
      { id: 'c1', text: 't-c1', created_at: '2026-11-01', user: { id: 'u1', name: 'Ana', image: { uri: 'http://x/a.jpg' } } },
    ]);
  });

  it('usa nombre e imagen por defecto', async () => {
    mockResult = { data: [crow('c1', 'u1', { author: { id: 'u1', name: '', photo_url: null } })], error: null };
    const [c] = await getPostComments('p1');
    expect(c.user.name).toBe('Usuario');
    expect(c.user.image).toBeDefined();
    expect(c.user.image).not.toHaveProperty('uri');
  });

  it('oculta comentarios de usuarios bloqueados', async () => {
    mockResult = { data: [crow('c1', 'u1'), crow('c2', 'bad')], error: null };
    const res = await getPostComments('p1', ['bad']);
    expect(res.map((c) => c.id)).toEqual(['c1']);
  });

  it('getPostComments lanza si hay error', async () => {
    mockResult = { data: null, error: { message: 'boom' } };
    await expect(getPostComments('p1')).rejects.toEqual({ message: 'boom' });
  });

  it('addComment inserta con post, usuario y texto y devuelve el id', async () => {
    mockResult = { data: { id: 'new' }, error: null };
    const id = await addComment('p1', { text: 'hola', user: { id: 'u1', name: 'Ana', image: null } });
    expect(id).toBe('new');
    expect(callsOf('from')).toEqual([['comments']]);
    expect(callsOf('insert')).toEqual([[{ post_id: 'p1', user_id: 'u1', text: 'hola' }]]);
    expect(callsOf('select')).toEqual([['id']]);
  });

  it('addComment lanza si hay error', async () => {
    mockResult = { data: null, error: { message: 'rls' } };
    await expect(addComment('p1', { text: 'x', user: { id: 'u1', name: 'A', image: null } })).rejects.toEqual({
      message: 'rls',
    });
  });

  it('deleteComment borra por id del comentario (ignora postId)', async () => {
    await deleteComment('p1', 'c1');
    expect(callsOf('from')).toEqual([['comments']]);
    expect(callsOf('delete')).toHaveLength(1);
    expect(callsOf('eq')).toEqual([['id', 'c1']]);
  });

  it('deleteComment lanza si hay error', async () => {
    mockResult = { data: null, error: { message: 'rls' } };
    await expect(deleteComment('p1', 'c1')).rejects.toEqual({ message: 'rls' });
  });
});

describe('commentService: filtro de contenido', () => {
  const user = { id: 'u1', name: 'Ana', image: null };
  beforeEach(() => {
    mockResult = { data: { id: 'c9' }, error: null };
    mockCalls.length = 0;
  });

  it('addComment rechaza texto ofensivo y no inserta', async () => {
    await expect(addComment('p1', { text: 'qué culero', user })).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(callsOf('insert')).toHaveLength(0);
  });

  it('addComment acepta texto limpio', async () => {
    await expect(addComment('p1', { text: 'Excelente computadora', user })).resolves.toBe('c9');
    expect(callsOf('insert')).toHaveLength(1);
  });
});
