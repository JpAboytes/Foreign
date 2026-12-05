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
const mockUpload = jest.fn<(...a: any[]) => Promise<string>>();
jest.mock('../imageService', () => ({ uploadImageToSupabase: (...a: any[]) => mockUpload(...a) }));
const mockTrack = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../analyticsService', () => ({ track: (...a: any[]) => mockTrack(...a) }));

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  getPostsWithUserData,
  getAllPosts,
  getPostsByUniversity,
  getPostsByFriends,
  getPostsByUser,
  uploadPostImage,
  createPostRecord,
  createPost,
  togglePostLike,
  deletePost,
} from '../postService';

const row = (over: any = {}) => ({
  id: 'p1',
  user_id: 'u1',
  image_url: 'http://x/p.jpg',
  caption: 'hola',
  created_at: '2026-11-01',
  author: { id: 'u1', name: 'Ana', photo_url: 'http://x/a.jpg', university: 'UNAM' },
  post_likes: [{ user_id: 'u2' }, { user_id: 'u3' }],
  ...over,
});

describe('postService', () => {
  let errSpy: any;
  beforeEach(() => {
    mockResult = { data: null, error: null };
    mockCalls.length = 0;
    mockUpload.mockReset();
    mockTrack.mockReset();
    errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('lecturas', () => {
    it('getPostsWithUserData consulta posts ordenados y mapea al modelo', async () => {
      mockResult = { data: [row()], error: null };
      const posts = await getPostsWithUserData();
      expect(callsOf('from')).toEqual([['posts']]);
      expect(callsOf('select')[0][0]).toContain('post_likes(user_id)');
      expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
      expect(callsOf('limit')).toEqual([[100]]);
      expect(posts).toEqual([
        {
          id: 'p1',
          image: 'http://x/p.jpg',
          content: 'hola',
          caption: 'hola',
          createdAt: '2026-11-01',
          userId: 'u1',
          user: { id: 'u1', name: 'Ana', image: { uri: 'http://x/a.jpg' }, university: 'UNAM' },
          likes: { u2: true, u3: true },
          likeCount: 2,
        },
      ]);
    });

    it('usa valores por defecto sin imagen, nombre, foto ni universidad', async () => {
      mockResult = {
        data: [row({ image_url: null, author: { id: 'u1', name: '', photo_url: null, university: null }, post_likes: [] })],
        error: null,
      };
      const [p] = await getPostsWithUserData();
      expect(p.image).toBe('');
      expect(p.user?.name).toBe('Usuario sin nombre');
      expect(p.user?.image).toBeDefined();
      expect(p.user?.image).not.toHaveProperty('uri');
      expect(p.user?.university).toBeUndefined();
      expect(p.likes).toEqual({});
      expect(p.likeCount).toBe(0);
    });

    it('getAllPosts es alias de getPostsWithUserData', () => {
      expect(getAllPosts).toBe(getPostsWithUserData);
    });

    it('getPostsByUniversity filtra por author.university', async () => {
      mockResult = { data: [], error: null };
      await expect(getPostsByUniversity('UNAM')).resolves.toEqual([]);
      expect(callsOf('eq')).toEqual([['author.university', 'UNAM']]);
    });

    it('getPostsByFriends filtra con in(user_id)', async () => {
      mockResult = { data: [row()], error: null };
      const posts = await getPostsByFriends(['u1', 'u9']);
      expect(callsOf('in')).toEqual([['user_id', ['u1', 'u9']]]);
      expect(posts).toHaveLength(1);
    });

    it('getPostsByFriends devuelve [] sin llamar al backend si no hay amigos', async () => {
      await expect(getPostsByFriends([])).resolves.toEqual([]);
      expect(mockCalls).toHaveLength(0);
    });

    it('getPostsByUser filtra por user_id', async () => {
      mockResult = { data: [], error: null };
      await getPostsByUser('u1');
      expect(callsOf('eq')).toEqual([['user_id', 'u1']]);
    });

    it.each([
      ['getPostsWithUserData', () => getPostsWithUserData()],
      ['getPostsByUniversity', () => getPostsByUniversity('UNAM')],
      ['getPostsByFriends', () => getPostsByFriends(['u1'])],
      ['getPostsByUser', () => getPostsByUser('u1')],
    ])('%s lanza el error de Supabase y lo registra', async (_n, fn) => {
      mockResult = { data: null, error: { message: 'boom' } };
      await expect(fn()).rejects.toEqual({ message: 'boom' });
      expect(errSpy).toHaveBeenCalled();
    });
  });

  describe('escritura', () => {
    it('uploadPostImage sube al bucket post-images bajo la carpeta del usuario', async () => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      await expect(uploadPostImage('file:///a.jpg', 'u1')).resolves.toBe('http://x/new.jpg');
      const [uri, bucket, path, opts] = mockUpload.mock.calls[0];
      expect(uri).toBe('file:///a.jpg');
      expect(bucket).toBe('post-images');
      expect(path).toMatch(/^u1\/\d+\.jpg$/);
      expect(opts).toEqual({ width: 1200, quality: 0.8 });
    });

    it('uploadPostImage propaga el error de subida', async () => {
      mockUpload.mockRejectedValue(new Error('upload'));
      await expect(uploadPostImage('f', 'u1')).rejects.toThrow('upload');
    });

    it('createPostRecord inserta y devuelve el id', async () => {
      mockResult = { data: { id: 'new' }, error: null };
      await expect(createPostRecord('u1', 'cap', 'http://x/i.jpg')).resolves.toBe('new');
      expect(callsOf('from')).toEqual([['posts']]);
      expect(callsOf('insert')).toEqual([[{ user_id: 'u1', caption: 'cap', image_url: 'http://x/i.jpg' }]]);
      expect(callsOf('select')).toEqual([['id']]);
    });

    it('createPostRecord lanza si Supabase devuelve error', async () => {
      mockResult = { data: null, error: { message: 'rls' } };
      await expect(createPostRecord('u1', 'c', 'i')).rejects.toEqual({ message: 'rls' });
    });

    it('createPost sube la imagen, guarda el post y registra analítica sin PII', async () => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      mockResult = { data: { id: 'new' }, error: null };
      await expect(createPost({ image: '', caption: 'cap', userId: 'u1' }, 'file:///a.jpg')).resolves.toBe('new');
      expect(callsOf('insert')[0][0]).toEqual({ user_id: 'u1', caption: 'cap', image_url: 'http://x/new.jpg' });
      expect(mockTrack).toHaveBeenCalledTimes(1);
      expect(mockTrack.mock.calls[0]).toEqual(['post_created']);
    });

    it('createPost no guarda ni registra analítica si falla la subida', async () => {
      mockUpload.mockRejectedValue(new Error('upload'));
      await expect(createPost({ image: '', caption: 'c', userId: 'u1' }, 'f')).rejects.toThrow('upload');
      expect(mockCalls).toHaveLength(0);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('createPost no registra analítica si falla el insert', async () => {
      mockUpload.mockResolvedValue('u');
      mockResult = { data: null, error: { message: 'x' } };
      await expect(createPost({ image: '', caption: 'c', userId: 'u1' }, 'f')).rejects.toEqual({ message: 'x' });
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('togglePostLike inserta el like cuando no estaba dado', async () => {
      await togglePostLike('p1', 'u1', false);
      expect(callsOf('from')).toEqual([['post_likes']]);
      expect(callsOf('insert')).toEqual([[{ post_id: 'p1', user_id: 'u1' }]]);
      expect(callsOf('delete')).toHaveLength(0);
    });

    it('togglePostLike borra el like cuando ya estaba dado', async () => {
      await togglePostLike('p1', 'u1', true);
      expect(callsOf('delete')).toHaveLength(1);
      expect(callsOf('eq')).toEqual([['post_id', 'p1'], ['user_id', 'u1']]);
      expect(callsOf('insert')).toHaveLength(0);
    });

    it.each([true, false])('togglePostLike lanza en error (isLiked=%s)', async (liked) => {
      mockResult = { data: null, error: { message: 'bad' } };
      await expect(togglePostLike('p1', 'u1', liked)).rejects.toEqual({ message: 'bad' });
    });

    it('deletePost borra por id', async () => {
      await deletePost('p1');
      expect(callsOf('from')).toEqual([['posts']]);
      expect(callsOf('eq')).toEqual([['id', 'p1']]);
    });

    it('deletePost lanza en error', async () => {
      mockResult = { data: null, error: { message: 'rls' } };
      await expect(deletePost('p1')).rejects.toEqual({ message: 'rls' });
    });
  });
});

describe('postService: filtro de contenido', () => {
  beforeEach(() => {
    mockResult = { data: { id: 'new' }, error: null };
    mockCalls.length = 0;
    mockUpload.mockReset();
    mockTrack.mockReset();
  });

  it('createPostRecord rechaza un pie ofensivo y no inserta', async () => {
    await expect(createPostRecord('u1', 'eres un pendejo', 'i')).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(callsOf('insert')).toHaveLength(0);
  });

  it('createPost rechaza un pie ofensivo antes de subir la imagen y sin analítica', async () => {
    await expect(createPost({ image: '', caption: 'p3nd3j0', userId: 'u1' }, 'file:///a.jpg')).rejects.toThrow(
      'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
    );
    expect(mockUpload).not.toHaveBeenCalled();
    expect(callsOf('insert')).toHaveLength(0);
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it('createPostRecord sigue funcionando con texto limpio', async () => {
    await expect(createPostRecord('u1', 'Disfrutando Culiacán', 'i')).resolves.toBe('new');
    expect(callsOf('insert')).toHaveLength(1);
  });
});
