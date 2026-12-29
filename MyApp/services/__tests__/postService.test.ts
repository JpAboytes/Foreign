import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any; status?: number } = { data: null, error: null };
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
const mockRemove = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../postImageCleanup', () => ({ removePostImages: (...a: any[]) => mockRemove(...a) }));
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
  getPostById,
  deletePost,
} from '../postService';

const row = (over: any = {}) => ({
  id: 'p1',
  user_id: 'u1',
  image_url: 'http://x/p.jpg',
  caption: 'hola',
  created_at: '2026-11-01',
  author: { id: 'u1', name: 'Ana', photo_url: 'http://x/a.jpg', university: 'UNAM', origin: 'Hermosillo', origin_state: 'Sonora' },
  ...over,
});

describe('postService', () => {
  let errSpy: any;
  beforeEach(() => {
    mockResult = { data: null, error: null };
    mockCalls.length = 0;
    mockUpload.mockReset();
    mockRemove.mockReset();
    mockTrack.mockReset();
    errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('lecturas', () => {
    it('getPostsWithUserData consulta posts ordenados y mapea al modelo', async () => {
      mockResult = { data: [row()], error: null };
      const posts = await getPostsWithUserData();
      expect(callsOf('from')).toEqual([['posts']]);
      expect(callsOf('select')[0][0]).not.toContain('post_likes');
      expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
      expect(callsOf('limit')).toEqual([[100]]);
      expect(posts).toEqual([
        {
          id: 'p1',
          image: 'http://x/p.jpg',
          caption: 'hola',
          createdAt: '2026-11-01',
          userId: 'u1',
          user: {
            id: 'u1', name: 'Ana', photo: 'http://x/a.jpg', university: 'UNAM', origin: 'Hermosillo', originState: 'Sonora',
          },
        },
      ]);
    });

    it('usa valores por defecto sin imagen, nombre, foto ni universidad', async () => {
      mockResult = {
        data: [row({ image_url: null, author: { id: 'u1', name: '', photo_url: null, university: null, origin: null, origin_state: null } })],
        error: null,
      };
      const [p] = await getPostsWithUserData();
      expect(p.image).toBe('');
      expect(p.user?.name).toBe('Usuario sin nombre');
      expect(p.user?.photo).toBeUndefined();
      expect(p.user?.university).toBeUndefined();
    });

    it('getPostById devuelve la postal, null si ya no existe y lanza si falla', async () => {
      mockResult = { data: row(), error: null };
      expect((await getPostById('p1'))?.id).toBe('p1');
      expect(callsOf('eq')).toEqual([['id', 'p1']]);
      mockResult = { data: null, error: null };
      await expect(getPostById('p1')).resolves.toBeNull();
      mockResult = { data: null, error: { message: 'x' } };
      await expect(getPostById('p1')).rejects.toEqual({ message: 'x' });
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

    const publish = () => createPost({ image: '', caption: 'c', userId: 'u1' }, 'f');

    it.each([
      ['RLS', { code: '42501', message: 'rls' }, 403],
      ['restricción', { code: '23514', message: 'check' }, 400],
    ])('createPost borra la foto si la base rechaza la fila (%s)', async (_n, error, status) => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      mockResult = { data: null, error, status };
      await expect(publish()).rejects.toBe(error);
      expect(mockRemove).toHaveBeenCalledWith('u1', ['http://x/new.jpg']);
    });

    it('createPost borra la foto y lanza ObjectionableContentError si el filtro del servidor la rechaza', async () => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      mockResult = { data: null, error: { code: 'P0001', hint: 'objectionable_content' }, status: 400 };
      await expect(publish()).rejects.toBeInstanceOf(ObjectionableContentError);
      expect(mockRemove).toHaveBeenCalledWith('u1', ['http://x/new.jpg']);
    });

    it.each([
      ['fallo de red', { code: '', message: 'TypeError: Network request failed' }, 0],
      ['gateway sin código', { message: '<html>502</html>' }, 502],
      ['5xx con código', { code: 'PGRST001', message: 'conexión' }, 503],
    ])('createPost no borra la foto si la fila pudo guardarse (%s)', async (_n, error, status) => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      mockResult = { data: null, error, status };
      await expect(publish()).rejects.toBe(error);
      expect(mockRemove).not.toHaveBeenCalled();
    });

    it('createPost con id: si la postal ya había llegado la da por mandada y borra la foto que sobra', async () => {
      mockUpload.mockResolvedValue('http://x/new.jpg');
      mockResult = { data: null, error: { code: '23505', message: 'duplicate key' }, status: 409 };
      await expect(createPost({ id: 'mio', image: '', caption: 'c', userId: 'u1' }, 'f')).resolves.toBe('mio');
      expect(callsOf('insert')[0][0]).toEqual({ id: 'mio', user_id: 'u1', caption: 'c', image_url: 'http://x/new.jpg' });
      expect(mockRemove).toHaveBeenCalledWith('u1', ['http://x/new.jpg']);
      expect(mockTrack).toHaveBeenCalledTimes(1);
      await expect(publish()).rejects.toMatchObject({ code: '23505' });
    });

    it('deletePost borra por id, y también la foto', async () => {
      mockResult = { data: { user_id: 'u1', image_url: 'http://x/p.jpg' }, error: null };
      await deletePost('p1');
      expect(mockRemove).toHaveBeenCalledWith('u1', ['http://x/p.jpg']);
      expect(callsOf('from')).toEqual([['posts']]);
      expect(callsOf('eq')).toEqual([['id', 'p1']]);
    });

    it('deletePost lanza en error y no toca la foto', async () => {
      mockResult = { data: null, error: { message: 'rls' } };
      await expect(deletePost('p1')).rejects.toEqual({ message: 'rls' });
      expect(mockRemove).not.toHaveBeenCalled();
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
