import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockStore = new Map<string, string>();
const mockFiles = new Set<string>();
const mockUpload = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpdate = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file://docs' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    async copy(dest: { uri: string }) {
      if (!this.exists) throw new Error('no existe');
      mockFiles.add(dest.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  },
}));
jest.mock('../imageService', () => ({ uploadProfileImage: (...a: any[]) => mockUpload(...a) }));
jest.mock('../userService', () => ({ createOrUpdateUserProfile: (...a: any[]) => mockUpdate(...a) }));

import { savePendingProfilePhoto, uploadPendingProfilePhoto } from '../pendingPhotoService';

const copies = () => [...mockFiles].filter((f) => f.startsWith('file://docs/'));

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockStore.clear();
  mockFiles.clear();
  mockFiles.add('file://cache/a.jpg');
  mockUpload.mockResolvedValue('https://cdn/a.jpg');
  mockUpdate.mockResolvedValue(undefined);
});

describe('foto elegida en el registro', () => {
  it('se sube al iniciar sesión aunque la caché ya no exista, y se limpia', async () => {
    expect(await savePendingProfilePhoto('u1', 'file://cache/a.jpg')).toBe(true);
    mockFiles.delete('file://cache/a.jpg');
    const [copy] = copies();

    expect(await uploadPendingProfilePhoto('u1', false)).toBe('https://cdn/a.jpg');
    expect(mockUpload).toHaveBeenCalledWith(copy, 'u1');
    expect(mockUpdate).toHaveBeenCalledWith('u1', { photo: 'https://cdn/a.jpg' });
    expect(copies()).toEqual([]);
    expect(await uploadPendingProfilePhoto('u1', false)).toBeNull();
  });

  it('no se sube a otra cuenta', async () => {
    await savePendingProfilePhoto('u1', 'file://cache/a.jpg');
    expect(await uploadPendingProfilePhoto('u2', false)).toBeNull();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(await uploadPendingProfilePhoto('u1', false)).toBe('https://cdn/a.jpg');
  });

  it('no reemplaza una foto que ya está en el perfil', async () => {
    await savePendingProfilePhoto('u1', 'file://cache/a.jpg');
    expect(await uploadPendingProfilePhoto('u1', true)).toBeNull();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(copies()).toEqual([]);
  });

  it('si falla la subida la conserva para reintentar', async () => {
    await savePendingProfilePhoto('u1', 'file://cache/a.jpg');
    mockUpload.mockRejectedValueOnce(new Error('sin red'));
    expect(await uploadPendingProfilePhoto('u1', false)).toBeNull();
    expect(await uploadPendingProfilePhoto('u1', false)).toBe('https://cdn/a.jpg');
  });

  it('varios eventos de sesión seguidos suben una sola vez', async () => {
    await savePendingProfilePhoto('u1', 'file://cache/a.jpg');
    await Promise.all([uploadPendingProfilePhoto('u1', false), uploadPendingProfilePhoto('u1', false)]);
    expect(mockUpload).toHaveBeenCalledTimes(1);
  });

  it('devuelve false si no se puede guardar', async () => {
    expect(await savePendingProfilePhoto('u1', 'file://cache/no.jpg')).toBe(false);
    expect(mockStore.size).toBe(0);
  });
});
