import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockResults: Record<string, { data: any; error: any }> = {};
const mockCalls: { table: string; op: string; args: any[][] }[] = [];
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();
const mockStorage = { setItem: jest.fn<(...a: any[]) => Promise<any>>(), getItem: jest.fn<(...a: any[]) => Promise<any>>() };

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    setItem: (...a: any[]) => mockStorage.setItem(...a),
    getItem: (...a: any[]) => mockStorage.getItem(...a),
  },
}));
const mockRemovePrevious = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../avatarCleanup', () => ({ removePreviousAvatars: (...a: any[]) => mockRemovePrevious(...a) }));
jest.mock('../supabase/client', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    from: (table: string) => {
      const rec = { table, op: 'from', args: [] as any[][] };
      mockCalls.push(rec);
      const c: any = new Proxy({}, {
        get: (_t, prop: string) => {
          if (prop === 'then') return (res: any, rej: any) => Promise.resolve(mockResults[table] ?? { data: null, error: null }).then(res, rej);
          return (...a: any[]) => { rec.args.push([prop, ...a]); return c; };
        },
      });
      return c;
    },
  },
}));

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  profileFromRow, profileToUpdate, createOrUpdateUserProfile, getUserProfile,
  saveProfileToStorage, getProfileFromStorage, isUserAdmin,
} from '../userService';

const row: any = {
  id: 'u1', name: 'Ana', university: 'UNAM', photo_url: 'http://p', interests: ['a'], origin: 'Oaxaca',
  created_at: '2026-01-01', terms_accepted_at: '2026-02-01', terms_version: 'v1',
};

beforeEach(() => {
  jest.resetAllMocks();
  mockCalls.length = 0;
  for (const k of Object.keys(mockResults)) delete mockResults[k];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('profileFromRow / profileToUpdate', () => {
  it('mapea la fila a UserProfile', () => {
    expect(profileFromRow(row, { isAdmin: true })).toEqual({
      uid: 'u1', email: null, name: 'Ana', university: 'UNAM', photo: 'http://p', interests: ['a'],
      origin: 'Oaxaca', createdAt: '2026-01-01', termsAcceptedAt: '2026-02-01', termsVersion: 'v1', isAdmin: true,
    });
  });
  it('convierte nulos a undefined', () => {
    const p = profileFromRow({ ...row, university: null, photo_url: null, origin: null });
    expect(p.university).toBeUndefined();
    expect(p.photo).toBeUndefined();
    expect(p.origin).toBeUndefined();
  });
  it('profileToUpdate solo incluye campos editables y vacíos pasan a null', () => {
    expect(profileToUpdate({ name: 'B', photo: '', university: '', origin: 'X', interests: [], isAdmin: true, uid: 'x' } as any))
      .toEqual({ name: 'B', photo_url: null, university: null, origin: 'X', interests: [] });
    expect(profileToUpdate({})).toEqual({});
  });
});

describe('campus y estado de origen', () => {
  it('se leen de la fila', () => {
    expect(profileFromRow({ ...row, campus_id: 'c1', origin_state: 'Sonora' })).toMatchObject({
      campusId: 'c1', originState: 'Sonora',
    });
  });
  it('guarda los intereses como los compara la base, sin repetir', () => {
    expect(profileToUpdate({ interests: ['Deportes', 'deportes', 'Musica', 'Cine'] })).toEqual({
      interests: ['deportes', 'música', 'Cine'],
    });
  });
  it('escribir la universidad a mano quita el campus', () => {
    expect(profileToUpdate({ campusId: null, university: 'Unison', originState: '' })).toEqual({
      campus_id: null, university: 'Unison', origin_state: null,
    });
  });
});

describe('createOrUpdateUserProfile', () => {
  it('actualiza profiles filtrando por id', async () => {
    mockResults.profiles = { data: null, error: null };
    await createOrUpdateUserProfile('u1', { name: 'Ana', photo: 'p' });
    expect(mockCalls[0].table).toBe('profiles');
    expect(mockCalls[0].args).toEqual([['update', { name: 'Ana', photo_url: 'p' }], ['eq', 'id', 'u1']]);
  });
  it('no llama a Supabase sin datos o sin campos editables', async () => {
    await createOrUpdateUserProfile('u1');
    await createOrUpdateUserProfile('u1', { isAdmin: true });
    expect(mockCalls).toHaveLength(0);
  });
  it('lanza el error de Supabase', async () => {
    const err = new Error('rls');
    mockResults.profiles = { data: null, error: err };
    await expect(createOrUpdateUserProfile('u1', { name: 'A' })).rejects.toBe(err);
  });
  it('al guardar una foto limpia las anteriores; sin foto nueva o si falla, no', async () => {
    await createOrUpdateUserProfile('u1', { photo: 'nueva' });
    expect(mockRemovePrevious).toHaveBeenCalledWith('u1', 'nueva');
    mockRemovePrevious.mockClear();
    await createOrUpdateUserProfile('u1', { name: 'A' });
    await createOrUpdateUserProfile('u1', { photo: '' });
    mockResults.profiles = { data: null, error: new Error('rls') };
    await expect(createOrUpdateUserProfile('u1', { photo: 'otra' })).rejects.toThrow('rls');
    expect(mockRemovePrevious).not.toHaveBeenCalled();
  });
});

describe('getUserProfile', () => {
  it('combina perfil, rol admin y mentor', async () => {
    mockResults.profiles = { data: row, error: null };
    mockResults.user_roles = { data: { role: 'admin' }, error: null };
    mockResults.mentors = { data: null, error: null };
    const p = await getUserProfile('u1');
    expect(p).toMatchObject({ uid: 'u1', name: 'Ana', isAdmin: true, isMentor: false });
    const roles = mockCalls.find((c) => c.table === 'user_roles')!;
    expect(roles.args).toEqual([['select', 'role'], ['eq', 'user_id', 'u1'], ['eq', 'role', 'admin'], ['maybeSingle']]);
    const prof = mockCalls.find((c) => c.table === 'profiles')!;
    expect(prof.args).toEqual([['select', '*'], ['eq', 'id', 'u1'], ['maybeSingle']]);
  });
  it('marca mentor si existe en mentors', async () => {
    mockResults.profiles = { data: row, error: null };
    mockResults.mentors = { data: { user_id: 'u1' }, error: null };
    expect(await getUserProfile('u1')).toMatchObject({ isAdmin: false, isMentor: true });
  });
  it('devuelve null si no hay perfil', async () => {
    mockResults.profiles = { data: null, error: null };
    expect(await getUserProfile('u1')).toBeNull();
  });
  it('lanza si falla la consulta del perfil', async () => {
    const err = new Error('db');
    mockResults.profiles = { data: null, error: err };
    await expect(getUserProfile('u1')).rejects.toBe(err);
  });
  it.each(['user_roles', 'mentors'])('lanza si falla %s, en vez de decir que no tiene ese rol', async (table) => {
    const err = new Error('sin red');
    mockResults.profiles = { data: row, error: null };
    mockResults[table] = { data: null, error: err };
    await expect(getUserProfile('u1')).rejects.toBe(err);
  });
});

describe('almacenamiento local', () => {
  it('guarda el perfil como JSON bajo userProfile', async () => {
    mockStorage.setItem.mockResolvedValue(undefined);
    await saveProfileToStorage({ name: 'Ana' });
    expect(mockStorage.setItem).toHaveBeenCalledWith('userProfile', JSON.stringify({ name: 'Ana' }));
  });
  it('saveProfileToStorage relanza el error', async () => {
    mockStorage.setItem.mockRejectedValue(new Error('full'));
    await expect(saveProfileToStorage({})).rejects.toThrow('full');
  });
  it('lee y parsea el perfil, o null si no existe', async () => {
    mockStorage.getItem.mockResolvedValueOnce('{"name":"Ana"}');
    expect(await getProfileFromStorage()).toEqual({ name: 'Ana' });
    mockStorage.getItem.mockResolvedValueOnce(null);
    expect(await getProfileFromStorage()).toBeNull();
  });
  it('getProfileFromStorage devuelve null con JSON inválido o error', async () => {
    mockStorage.getItem.mockResolvedValueOnce('{mal');
    expect(await getProfileFromStorage()).toBeNull();
    mockStorage.getItem.mockRejectedValueOnce(new Error('x'));
    expect(await getProfileFromStorage()).toBeNull();
  });
});

describe('isUserAdmin', () => {
  it('llama la RPC is_admin y devuelve su resultado', async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    expect(await isUserAdmin()).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('is_admin');
  });
  it('devuelve false si la RPC falla', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('x') });
    expect(await isUserAdmin()).toBe(false);
  });
});

describe('createOrUpdateUserProfile: filtro de contenido', () => {
  it.each([
    ['nombre', { name: 'Don Pendejo' }],
    ['origen', { origin: 'la verga' }],
    ['intereses', { interests: ['música', 'putas'] }],
  ])('rechaza %s ofensivo y no actualiza', async (_label, data) => {
    await expect(createOrUpdateUserProfile('u1', data as any)).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mockCalls).toHaveLength(0);
  });

  it('acepta un perfil limpio', async () => {
    await createOrUpdateUserProfile('u1', { name: 'Ana', origin: 'Culiacán', interests: ['música'] });
    expect(mockCalls.length).toBeGreaterThan(0);
  });
});
