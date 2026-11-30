import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data: any; error: any }> = {};
const mockCalls: { table: string; args: any[][] }[] = [];
const mockUpload = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetProfile = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpdateProfile = jest.fn<(...a: any[]) => Promise<any>>();
const mockPostsByUser = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('../supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const rec = { table, args: [] as any[][] };
      mockCalls.push(rec);
      const c: any = new Proxy({}, {
        get: (_t, prop: string) => {
          if (prop === 'then') return (res: any, rej: any) => Promise.resolve(mockResults[table] ?? { data: [], error: null }).then(res, rej);
          return (...a: any[]) => { rec.args.push([prop, ...a]); return c; };
        },
      });
      return c;
    },
  },
}));
jest.mock('../imageService', () => ({ uploadProfileImage: (...a: any[]) => mockUpload(...a) }));
jest.mock('../userService', () => ({
  getUserProfile: (...a: any[]) => mockGetProfile(...a),
  createOrUpdateUserProfile: (...a: any[]) => mockUpdateProfile(...a),
}));
jest.mock('../postService', () => ({ getPostsByUser: (...a: any[]) => mockPostsByUser(...a) }));

import {
  getUserProfileById, updateUserProfile, updateProfilePhoto, getUserPosts, getFriendIds,
} from '../profileService';

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('delegaciones', () => {
  it('getUserProfileById delega en getUserProfile', async () => {
    mockGetProfile.mockResolvedValue({ uid: 'u1' });
    expect(await getUserProfileById('u1')).toEqual({ uid: 'u1' });
    expect(mockGetProfile).toHaveBeenCalledWith('u1');
  });
  it('updateUserProfile delega en createOrUpdateUserProfile y propaga errores', async () => {
    mockUpdateProfile.mockResolvedValueOnce(undefined);
    await updateUserProfile('u1', { name: 'A' });
    expect(mockUpdateProfile).toHaveBeenCalledWith('u1', { name: 'A' });
    mockUpdateProfile.mockRejectedValueOnce(new Error('rls'));
    await expect(updateUserProfile('u1', { name: 'A' })).rejects.toThrow('rls');
  });
  it('getUserPosts delega en getPostsByUser', async () => {
    mockPostsByUser.mockResolvedValue([{ id: 'p1' }]);
    expect(await getUserPosts('u1')).toEqual([{ id: 'p1' }]);
    expect(mockPostsByUser).toHaveBeenCalledWith('u1');
  });
});

describe('updateProfilePhoto', () => {
  it('sube la imagen, guarda la URL en el perfil y la devuelve', async () => {
    mockUpload.mockResolvedValue('http://foto');
    mockUpdateProfile.mockResolvedValue(undefined);
    expect(await updateProfilePhoto('u1', 'file://x')).toBe('http://foto');
    expect(mockUpload).toHaveBeenCalledWith('file://x', 'u1');
    expect(mockUpdateProfile).toHaveBeenCalledWith('u1', { photo: 'http://foto' });
  });
  it('si falla la subida no actualiza el perfil y relanza', async () => {
    mockUpload.mockRejectedValue(new Error('upload'));
    await expect(updateProfilePhoto('u1', 'file://x')).rejects.toThrow('upload');
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });
  it('relanza si falla guardar la URL', async () => {
    mockUpload.mockResolvedValue('http://foto');
    mockUpdateProfile.mockRejectedValue(new Error('db'));
    await expect(updateProfilePhoto('u1', 'file://x')).rejects.toThrow('db');
  });
});

describe('getFriendIds', () => {
  it('consulta amistades aceptadas y devuelve el id del otro lado', async () => {
    mockResults.friendships = {
      data: [
        { requester_id: 'u1', addressee_id: 'a' },
        { requester_id: 'b', addressee_id: 'u1' },
      ],
      error: null,
    };
    expect(await getFriendIds('u1')).toEqual(['a', 'b']);
    expect(mockCalls[0].table).toBe('friendships');
    expect(mockCalls[0].args).toEqual([
      ['select', 'requester_id, addressee_id'],
      ['eq', 'status', 'accepted'],
      ['or', 'requester_id.eq.u1,addressee_id.eq.u1'],
    ]);
  });
  it('lanza el error de Supabase', async () => {
    const err = new Error('db');
    mockResults.friendships = { data: null, error: err };
    await expect(getFriendIds('u1')).rejects.toBe(err);
  });
});
