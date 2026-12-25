import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockList = jest.fn<(...a: any[]) => Promise<any>>();
const mockRemove = jest.fn<(...a: any[]) => Promise<any>>();
const mockLogError = jest.fn();

jest.mock('../supabase/client', () => ({
  supabase: {
    storage: {
      from: (bucket: string) => ({
        list: (...a: any[]) => mockList(bucket, ...a),
        remove: (...a: any[]) => mockRemove(bucket, ...a),
      }),
    },
  },
}));
jest.mock('../monitoring', () => ({ logError: (...a: any[]) => mockLogError(...a) }));

import { removePreviousAvatars } from '../avatarCleanup';

const url = (path: string) => `https://x.supabase.co/storage/v1/object/public/avatars/${path}`;

beforeEach(() => {
  jest.resetAllMocks();
  mockRemove.mockImplementation(async (_bucket, paths) => ({ data: paths.map((name: string) => ({ name })), error: null }));
});

describe('removePreviousAvatars', () => {
  it('borra solo las fotos anteriores: ni la actual, ni una más nueva, ni otros archivos', async () => {
    mockList.mockResolvedValue({
      data: ['avatar-100.jpg', 'avatar-200.jpg', 'avatar-300.jpg', 'avatar-400.jpg', 'otra.jpg'].map((name) => ({ name })),
      error: null,
    });
    await removePreviousAvatars('u1', url('u1/avatar-300.jpg'));
    expect(mockList).toHaveBeenCalledWith('avatars', 'u1', { limit: 100 });
    expect(mockRemove).toHaveBeenCalledWith('avatars', ['u1/avatar-100.jpg', 'u1/avatar-200.jpg']);
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it('no toca Storage si la foto actual no es de su carpeta', async () => {
    for (const current of [null, '', 'https://lh3.googleusercontent.com/a/foto', url('u2/avatar-300.jpg')]) {
      await removePreviousAvatars('u1', current);
    }
    expect(mockList).not.toHaveBeenCalled();
  });

  it('sin fotos anteriores no llama a remove', async () => {
    mockList.mockResolvedValue({ data: [{ name: 'avatar-300.jpg' }], error: null });
    await removePreviousAvatars('u1', url('u1/avatar-300.jpg'));
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('si algo falla lo registra y no lanza', async () => {
    const current = url('u1/avatar-300.jpg');
    mockList.mockResolvedValueOnce({ data: null, error: new Error('sin red') });
    await expect(removePreviousAvatars('u1', current)).resolves.toBeUndefined();
    mockList.mockResolvedValue({ data: [{ name: 'avatar-100.jpg' }], error: null });
    mockRemove.mockResolvedValueOnce({ data: [], error: null });
    await expect(removePreviousAvatars('u1', current)).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledTimes(2);
  });
});
