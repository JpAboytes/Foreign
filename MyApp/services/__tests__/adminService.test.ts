import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data?: any; error: any; count?: number | null }> = {};
/** Respuestas en orden para una tabla; al acabarse se usa `mockResults`. */
const mockQueues: Record<string, { data?: any; error: any }[]> = {};
const mockCalls: { table: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
const mockRemove = jest.fn<(paths: string[]) => Promise<any>>();

jest.mock('../supabase/client', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    functions: { invoke: jest.fn() },
    storage: { from: (bucket: string) => ({ remove: (paths: string[]) => mockRemove([bucket, ...paths]) }) },
    from: (table: string) => {
      const rec = { table, args: [] as any[][] };
      mockCalls.push(rec);
      const c: any = new Proxy({}, {
        get: (_t, prop: string) => {
          if (prop === 'then') return (res: any, rej: any) => Promise.resolve(mockQueues[table]?.shift() ?? mockResults[table] ?? { data: null, error: null }).then(res, rej);
          return (...a: any[]) => { rec.args.push([prop, ...a]); return c; };
        },
      });
      return c;
    },
  },
}));

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  getAdminCounts, listAdminItems, sortAdminItems, deleteAdminItem, listMentorCandidates,
  addMentor, getEditableItem, updateEditableItem,
} from '../adminService';

const userRows = [
  { id: 'u1', name: 'Ana', email: 'a@x.mx', photo_url: null, is_admin: true, is_mentor: false, created_at: 't1' },
  { id: 'u2', name: 'Beto', email: 'b@x.mx', photo_url: 'p.jpg', is_admin: false, is_mentor: true, created_at: 't2' },
  { id: 'u3', name: 'Caro', email: 'c@x.mx', photo_url: null, is_admin: false, is_mentor: false, created_at: 't3' },
];

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
  for (const k of Object.keys(mockQueues)) delete mockQueues[k];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getAdminCounts', () => {
  it('devuelve los conteos por tabla', async () => {
    mockResults.profiles = { count: 10, error: null };
    mockResults.mentors = { count: 2, error: null };
    mockResults.posts = { count: 0, error: null };
    mockResults.map_locations = { count: null, error: null };
    mockResults.forum_questions = { count: 5, error: null };
    const request = { name: 'UCA', campus: 'Ensenada', city: 'Ensenada', state: 'Baja California', created_at: '2026-12-25T00:00:00Z' };
    mockResults.university_requests = {
      data: [
        { ...request, id: 'r1', email_domain: 'uca.mx' },
        { ...request, id: 'r2', email_domain: 'uca.mx' },
        { ...request, id: 'r3', email_domain: null },
      ],
      error: null,
    };
    expect(await getAdminCounts()).toEqual({ students: 10, mentors: 2, posts: 0, locations: 0, forums: 5, universities: 2 });
    expect(mockCalls[0].args).toEqual([['select', '*', { count: 'exact', head: true }]]);
  });
  it('un conteo que falla es null y no afecta a los demás', async () => {
    mockResults.profiles = { count: 10, error: null };
    mockResults.mentors = { count: null, error: { message: 'x' } };
    mockResults.posts = { count: 1, error: null };
    mockResults.map_locations = { count: 1, error: null };
    mockResults.forum_questions = { count: 1, error: null };
    const r = await getAdminCounts();
    expect(r.mentors).toBeNull();
    expect(r.students).toBe(10);
    expect(console.error).toHaveBeenCalled();
  });
});

describe('listAdminItems', () => {
  it('users: mapea la RPC admin_list_users y calcula el rol', async () => {
    mockRpc.mockResolvedValue({ data: userRows, error: null });
    const r: any[] = await listAdminItems('users');
    expect(mockRpc).toHaveBeenCalledWith('admin_list_users');
    expect(r.map((u) => u.role)).toEqual(['Administrador', 'Mentor', undefined]);
    expect(r[0].photoURL).toBeUndefined();
    expect(r[1].photoURL).toBe('p.jpg');
  });
  it('users: data nulo devuelve lista vacía', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    expect(await listAdminItems('users')).toEqual([]);
  });
  it('users: lanza el error de la RPC', async () => {
    const err = { message: 'forbidden' };
    mockRpc.mockResolvedValue({ data: null, error: err });
    await expect(listAdminItems('users')).rejects.toBe(err);
  });
  it('mentors: mapea el join con perfiles', async () => {
    mockResults.mentors = {
      data: [{ user_id: 'm1', topics: ['Becas', 'Visas'], created_at: 't', profile: { name: 'Mia', photo_url: null } }],
      error: null,
    };
    expect(await listAdminItems('mentors')).toEqual([
      { id: 'm1', name: 'Mia', photoURL: undefined, areas: ['Becas', 'Visas'], specialty: 'Becas, Visas', createdAt: 't' },
    ]);
  });
  it('mentors: lanza si falla', async () => {
    mockResults.mentors = { data: null, error: new Error('x') };
    await expect(listAdminItems('mentors')).rejects.toThrow('x');
  });
  it('posts: mapea likes y autor, con defaults', async () => {
    mockResults.posts = {
      data: [
        { id: 'p1', caption: 'hola', image_url: 'i.jpg', created_at: 't', author: { name: 'Ana' }, post_likes: [{ count: 3 }] },
        { id: 'p2', caption: 'x', image_url: null, created_at: 't', author: null, post_likes: [] },
      ],
      error: null,
    };
    const r: any[] = await listAdminItems('posts');
    expect(r[0]).toMatchObject({ id: 'p1', image: 'i.jpg', userName: 'Ana', likesCount: 3 });
    expect(r[1]).toMatchObject({ image: undefined, userName: undefined, likesCount: 0 });
    expect(mockCalls[0].args[1]).toEqual(['order', 'created_at', { ascending: false }]);
  });
  it('posts: lanza si falla', async () => {
    mockResults.posts = { data: null, error: new Error('x') };
    await expect(listAdminItems('posts')).rejects.toThrow('x');
  });
  it('locations: mapea coordenadas, tipos e imagen', async () => {
    mockResults.map_locations = {
      data: [{ id: 'l1', title: 'T', description: 'D', latitude: 1, longitude: 2, types: ['restaurant', 'other'], image_urls: ['a.jpg'], created_at: 't' }],
      error: null,
    };
    expect(await listAdminItems('locations')).toEqual([{
      id: 'l1', title: 'T', description: 'D', geoPoint: { latitude: 1, longitude: 2 },
      imageUrl: 'a.jpg', type: ['restaurant', 'other'], typeLabel: 'restaurant, other', createdAt: 't',
    }]);
  });
  it('locations: lanza si falla', async () => {
    mockResults.map_locations = { data: null, error: new Error('x') };
    await expect(listAdminItems('locations')).rejects.toThrow('x');
  });
  it('forums: mapea el autor', async () => {
    mockResults.forum_questions = {
      data: [{ id: 'f1', title: 'Q', created_at: 't', author: { name: 'Ana' } }, { id: 'f2', title: 'R', created_at: 't', author: null }],
      error: null,
    };
    const r: any[] = await listAdminItems('forums');
    expect(r.map((f) => f.authorName)).toEqual(['Ana', undefined]);
  });
  it('forums: lanza si falla', async () => {
    mockResults.forum_questions = { data: null, error: new Error('x') };
    await expect(listAdminItems('forums')).rejects.toThrow('x');
  });
});

describe('sortAdminItems', () => {
  const items: any[] = [{ id: '1', name: 'beto' }, { id: '2', name: 'Ana' }, { id: '3' }, { id: '4', name: 'Álvaro' }];
  it('ordena ascendente sin distinguir mayúsculas ni acentos, sin mutar', () => {
    const r = sortAdminItems(items, 'name', 'asc');
    expect(r.map((i) => i.id)).toEqual(['3', '4', '2', '1']);
    expect(items.map((i) => i.id)).toEqual(['1', '2', '3', '4']);
  });
  it('ordena descendente', () => {
    expect(sortAdminItems(items, 'name', 'desc').map((i) => i.id)).toEqual(['1', '2', '4', '3']);
  });
  it('el campo type usa typeLabel', () => {
    const locs: any[] = [{ id: 'a', typeLabel: 'housing' }, { id: 'b', typeLabel: 'bar' }];
    expect(sortAdminItems(locs, 'type', 'asc').map((i) => i.id)).toEqual(['b', 'a']);
  });
});

describe('deleteAdminItem (resto de categorías)', () => {
  it('mentors: solo borra la fila de mentors por user_id', async () => {
    await deleteAdminItem('mentors', 'm1');
    expect(mockCalls[0]).toEqual({ table: 'mentors', args: [['delete'], ['eq', 'user_id', 'm1']] });
  });
  it('mentors: lanza el error', async () => {
    const err = { message: 'x' };
    mockResults.mentors = { data: null, error: err };
    await expect(deleteAdminItem('mentors', 'm1')).rejects.toBe(err);
  });
  it('forums: borra de forum_questions por id', async () => {
    await deleteAdminItem('forums', 'x1');
    expect(mockCalls).toEqual([{ table: 'forum_questions', args: [['delete'], ['eq', 'id', 'x1']] }]);
    expect(mockRemove).not.toHaveBeenCalled();
  });
  it.each([
    ['posts', 'posts', { user_id: 'u1', image_url: null }],
    ['locations', 'map_locations', { created_by: 'u1', image_urls: [] }],
  ] as const)('%s: borra de %s por id', async (cat, table, data) => {
    mockResults[table] = { data, error: null };
    await deleteAdminItem(cat, 'x1');
    expect(mockCalls[1]).toEqual({ table, args: [['delete'], ['eq', 'id', 'x1']] });
    expect(mockRemove).not.toHaveBeenCalled();
  });

  const url = (path: string) => `https://x.supabase.co/storage/v1/object/public/post-images/${path}`;
  it('posts: borra también su foto', async () => {
    mockResults.posts = { data: { user_id: 'u1', image_url: url('u1/1.jpg?v=2') }, error: null };
    mockRemove.mockResolvedValue({ data: [{}], error: null });
    await deleteAdminItem('posts', 'p1');
    expect(mockRemove).toHaveBeenCalledWith(['post-images', 'u1/1.jpg']);
    expect(console.error).not.toHaveBeenCalled();
  });
  it('locations: borra todas sus fotos', async () => {
    mockResults.map_locations = { data: { created_by: 'u1', image_urls: [url('u1/map/1.jpg'), url('u1/map/2.jpg')] }, error: null };
    mockRemove.mockResolvedValue({ data: [{}, {}], error: null });
    await deleteAdminItem('locations', 'l1');
    expect(mockRemove).toHaveBeenCalledWith(['post-images', 'u1/map/1.jpg', 'u1/map/2.jpg']);
  });
  it('no borra fotos de otra persona ni URLs de fuera', async () => {
    mockResults.map_locations = {
      data: { created_by: 'u1', image_urls: [url('u2/1.jpg'), 'https://otro.mx/u1/1.jpg', url('u1/%E0%A4%A')] },
      error: null,
    };
    await deleteAdminItem('locations', 'l1');
    expect(mockRemove).not.toHaveBeenCalled();
  });
  it.each([
    ['falla', { data: null, error: new Error('red') }],
    ['no borra nada', { data: [], error: null }],
  ])('si Storage %s, la publicación sigue eliminada y se registra', async (_caso, result) => {
    mockResults.posts = { data: { user_id: 'u1', image_url: url('u1/1.jpg') }, error: null };
    mockRemove.mockResolvedValue(result);
    await expect(deleteAdminItem('posts', 'p1')).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
  it('lanza el error si falla el delete', async () => {
    const err = { message: 'x' };
    mockResults.posts = { data: null, error: err };
    await expect(deleteAdminItem('posts', 'p1')).rejects.toBe(err);
  });
});

describe('listMentorCandidates', () => {
  it('excluye a los usuarios que ya son mentores', async () => {
    mockRpc.mockResolvedValue({ data: userRows, error: null });
    const r = await listMentorCandidates();
    expect(r.map((u) => u.id)).toEqual(['u1', 'u3']);
  });
  it('propaga el error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('x') });
    await expect(listMentorCandidates()).rejects.toThrow('x');
  });
});

describe('addMentor', () => {
  it('inserta user_id y topics', async () => {
    await addMentor('u1', ['Becas']);
    expect(mockCalls[0]).toEqual({ table: 'mentors', args: [['insert', { user_id: 'u1', topics: ['Becas'] }]] });
  });
  it('lanza el error', async () => {
    const err = { message: 'x' };
    mockResults.mentors = { data: null, error: err };
    await expect(addMentor('u1', [])).rejects.toBe(err);
    expect(mockCalls).toHaveLength(1);
  });
  it('si el intento anterior sí llegó, guarda las áreas y no es un error', async () => {
    mockQueues.mentors = [{ error: { code: '23505', message: 'duplicate key' } }];
    await expect(addMentor('u1', ['Becas', 'Deportes'])).resolves.toBeUndefined();
    expect(mockCalls[1]).toEqual({ table: 'mentors', args: [['update', { topics: ['Becas', 'Deportes'] }], ['eq', 'user_id', 'u1']] });
  });
  it('si al reintentar tampoco se guardan las áreas, lanza el error', async () => {
    const err = { message: 'sin red' };
    mockQueues.mentors = [{ error: { code: '23505', message: 'duplicate key' } }, { error: err }];
    await expect(addMentor('u1', ['Becas'])).rejects.toBe(err);
  });
});

describe('getEditableItem', () => {
  it('users: devuelve el nombre y no consulta mentors', async () => {
    mockResults.profiles = { data: { name: 'Ana' }, error: null };
    expect(await getEditableItem('users', 'u1')).toEqual({ name: 'Ana', areas: [] });
    expect(mockCalls.map((c) => c.table)).toEqual(['profiles']);
  });
  it('mentors: incluye los temas', async () => {
    mockResults.profiles = { data: { name: 'Mia' }, error: null };
    mockResults.mentors = { data: { topics: ['Becas'] }, error: null };
    expect(await getEditableItem('mentors', 'm1')).toEqual({ name: 'Mia', areas: ['Becas'] });
  });
  it('sin perfil ni mentor devuelve valores vacíos', async () => {
    mockResults.profiles = { data: null, error: null };
    mockResults.mentors = { data: null, error: null };
    expect(await getEditableItem('mentors', 'm1')).toEqual({ name: '', areas: [] });
  });
  it('lanza si falla profiles', async () => {
    mockResults.profiles = { data: null, error: new Error('p') };
    await expect(getEditableItem('users', 'u1')).rejects.toThrow('p');
  });
  it('lanza si falla mentors', async () => {
    mockResults.profiles = { data: { name: 'Mia' }, error: null };
    mockResults.mentors = { data: null, error: new Error('m') };
    await expect(getEditableItem('mentors', 'm1')).rejects.toThrow('m');
  });
});

describe('updateEditableItem', () => {
  it('users: actualiza solo el nombre del perfil', async () => {
    await updateEditableItem('users', 'u1', { name: 'Nuevo', areas: ['x'] });
    expect(mockCalls).toHaveLength(1);
    expect(mockCalls[0]).toEqual({ table: 'profiles', args: [['update', { name: 'Nuevo' }], ['eq', 'id', 'u1']] });
  });
  it('mentors: actualiza perfil y temas', async () => {
    await updateEditableItem('mentors', 'm1', { name: 'N', areas: ['Becas'] });
    expect(mockCalls[1]).toEqual({ table: 'mentors', args: [['update', { topics: ['Becas'] }], ['eq', 'user_id', 'm1']] });
  });
  it('mentors sin areas no toca mentors', async () => {
    await updateEditableItem('mentors', 'm1', { name: 'N' });
    expect(mockCalls).toHaveLength(1);
  });
  it('lanza si falla el perfil y no sigue', async () => {
    mockResults.profiles = { data: null, error: new Error('p') };
    await expect(updateEditableItem('mentors', 'm1', { name: 'N', areas: [] })).rejects.toThrow('p');
    expect(mockCalls).toHaveLength(1);
  });
  it('lanza si falla la actualización de mentors', async () => {
    mockResults.mentors = { data: null, error: new Error('m') };
    await expect(updateEditableItem('mentors', 'm1', { name: 'N', areas: [] })).rejects.toThrow('m');
  });
});

describe('filtro de contenido ofensivo', () => {
  const serverError = { code: 'P0001', message: 'x', hint: 'objectionable_content' };
  it('updateEditableItem rechaza un nombre ofensivo sin llamar a supabase', async () => {
    await expect(updateEditableItem('users', 'u1', { name: 'eres un pendejo' })).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockCalls).toHaveLength(0);
  });
  it('updateEditableItem rechaza un tema ofensivo sin llamar a supabase', async () => {
    await expect(updateEditableItem('mentors', 'm1', { name: 'Ana', areas: ['Becas', 'puta madre'] })).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockCalls).toHaveLength(0);
  });
  it('addMentor rechaza un tema ofensivo sin llamar a supabase', async () => {
    await expect(addMentor('u1', ['Becas', 'qué culero'])).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockCalls).toHaveLength(0);
  });
  it('addMentor mapea el rechazo del servidor', async () => {
    mockResults.mentors = { data: null, error: serverError };
    await expect(addMentor('u1', ['Becas'])).rejects.toBeInstanceOf(ObjectionableContentError);
  });
  it('updateEditableItem mapea el rechazo del servidor (perfil y mentors)', async () => {
    mockResults.profiles = { data: null, error: serverError };
    await expect(updateEditableItem('users', 'u1', { name: 'Ana' })).rejects.toBeInstanceOf(ObjectionableContentError);
    delete mockResults.profiles;
    mockResults.mentors = { data: null, error: serverError };
    await expect(updateEditableItem('mentors', 'm1', { name: 'Ana', areas: ['Becas'] })).rejects.toBeInstanceOf(ObjectionableContentError);
  });
});
