import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';

const mockLaunch = jest.fn<(...a: any[]) => Promise<any>>();
const mockManipulate = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpload = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetPublicUrl = jest.fn<(...a: any[]) => any>();
const mockStorageFrom = jest.fn<(...a: any[]) => any>();

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...a: any[]) => mockLaunch(...a),
  MediaTypeOptions: { Images: 'Images' },
}));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: (...a: any[]) => mockManipulate(...a),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('../supabase/client', () => ({
  supabase: { storage: { from: (...a: any[]) => mockStorageFrom(...a) } },
}));

import { pickImageFromLibrary, processImage, uploadImageToSupabase, uploadPrivateImage, uploadProfileImage } from '../imageService';

const originalFetch = globalThis.fetch;
const buffer = new ArrayBuffer(4);
const mockFetch = jest.fn<(...a: any[]) => Promise<any>>();

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockStorageFrom.mockReturnValue({ upload: mockUpload, getPublicUrl: mockGetPublicUrl });
  mockManipulate.mockResolvedValue({ uri: 'file://proc.jpg' });
  mockFetch.mockResolvedValue({ arrayBuffer: async () => buffer });
  mockUpload.mockResolvedValue({ error: null });
  mockGetPublicUrl.mockReturnValue({ data: { publicUrl: 'https://cdn/x.jpg' } });
  globalThis.fetch = mockFetch as any;
});
afterEach(() => { globalThis.fetch = originalFetch; });

describe('pickImageFromLibrary', () => {
  it('devuelve el uri de la primera imagen con opciones por defecto', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://a.jpg' }, { uri: 'file://b.jpg' }] });
    expect(await pickImageFromLibrary()).toBe('file://a.jpg');
    expect(mockLaunch).toHaveBeenCalledWith({ mediaTypes: 'Images', allowsEditing: true, aspect: undefined, quality: 1 });
  });
  it('respeta las opciones recibidas', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ uri: 'u' }] });
    await pickImageFromLibrary({ allowsEditing: false, aspect: [4, 3], quality: 0.5 });
    expect(mockLaunch).toHaveBeenCalledWith(expect.objectContaining({ allowsEditing: false, aspect: [4, 3], quality: 0.5 }));
  });
  it('devuelve null si el usuario cancela', async () => {
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    expect(await pickImageFromLibrary()).toBeNull();
  });
  it('devuelve null si no hay assets', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [] });
    expect(await pickImageFromLibrary()).toBeNull();
  });
  it('relanza el error del selector', async () => {
    const err = new Error('sin permiso');
    mockLaunch.mockRejectedValue(err);
    await expect(pickImageFromLibrary()).rejects.toBe(err);
    expect(console.error).toHaveBeenCalled();
  });
});

describe('processImage', () => {
  it('redimensiona a 1000 y comprime a 0.7 JPEG por defecto', async () => {
    expect(await processImage('file://a.jpg')).toBe('file://proc.jpg');
    expect(mockManipulate).toHaveBeenCalledWith('file://a.jpg', [{ resize: { width: 1000 } }], { compress: 0.7, format: 'jpeg' });
  });
  it('usa width y quality personalizados', async () => {
    await processImage('u', { width: 500, quality: 0.3 });
    expect(mockManipulate).toHaveBeenCalledWith('u', [{ resize: { width: 500 } }], { compress: 0.3, format: 'jpeg' });
  });
  it('respeta quality 0 (no la reemplaza por el valor por defecto)', async () => {
    await processImage('u', { quality: 0 });
    expect(mockManipulate).toHaveBeenCalledWith('u', [{ resize: { width: 1000 } }], { compress: 0, format: 'jpeg' });
  });
  it('relanza el error del manipulador', async () => {
    const err = new Error('x');
    mockManipulate.mockRejectedValue(err);
    await expect(processImage('u')).rejects.toBe(err);
  });
});

describe('uploadImageToSupabase', () => {
  it('procesa, sube con upsert y devuelve la URL pública', async () => {
    const url = await uploadImageToSupabase('file://a.jpg', 'post-images', 'u1/p.jpg', { width: 600 });
    expect(mockManipulate).toHaveBeenCalledWith('file://a.jpg', [{ resize: { width: 600 } }], expect.anything());
    expect(mockFetch).toHaveBeenCalledWith('file://proc.jpg');
    expect(mockStorageFrom).toHaveBeenCalledWith('post-images');
    expect(mockUpload).toHaveBeenCalledWith('u1/p.jpg', buffer, { contentType: 'image/jpeg', upsert: true });
    expect(mockGetPublicUrl).toHaveBeenCalledWith('u1/p.jpg');
    expect(url).toBe('https://cdn/x.jpg');
  });
  it('lanza si Storage devuelve error y no pide la URL', async () => {
    const err = { message: 'denied' };
    mockUpload.mockResolvedValue({ error: err });
    await expect(uploadImageToSupabase('u', 'avatars', 'u1/a.jpg')).rejects.toBe(err);
    expect(mockGetPublicUrl).not.toHaveBeenCalled();
  });
  it('lanza si falla el procesamiento y no sube', async () => {
    mockManipulate.mockRejectedValue(new Error('x'));
    await expect(uploadImageToSupabase('u', 'avatars', 'p')).rejects.toThrow('x');
    expect(mockUpload).not.toHaveBeenCalled();
  });
  it('lanza si falla la lectura del archivo', async () => {
    mockFetch.mockRejectedValue(new Error('net'));
    await expect(uploadImageToSupabase('u', 'avatars', 'p')).rejects.toThrow('net');
  });
});

describe('uploadProfileImage', () => {
  it('sube al bucket avatars bajo la carpeta del usuario con 800px y 0.8', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(123);
    const url = await uploadProfileImage('file://a.jpg', 'u1');
    expect(mockManipulate).toHaveBeenCalledWith('file://a.jpg', [{ resize: { width: 800 } }], { compress: 0.8, format: 'jpeg' });
    expect(mockStorageFrom).toHaveBeenCalledWith('avatars');
    expect(mockUpload.mock.calls[0][0]).toBe('u1/avatar-123.jpg');
    expect(url).toBe('https://cdn/x.jpg');
  });
  it('propaga el error de subida', async () => {
    mockUpload.mockResolvedValue({ error: new Error('x') });
    await expect(uploadProfileImage('u', 'u1')).rejects.toThrow('x');
  });
});

describe('uploadPrivateImage', () => {
  it('sube la foto ya codificada otra vez, sin pedir URL pública ni reemplazar', async () => {
    await uploadPrivateImage('file://con-ubicacion.jpg', 'housing-photos', 'u1/a.jpg', { width: 1200 });
    expect(mockFetch).toHaveBeenCalledWith('file://proc.jpg');
    expect(mockUpload).toHaveBeenCalledWith('u1/a.jpg', buffer, { contentType: 'image/jpeg' });
    expect(mockGetPublicUrl).not.toHaveBeenCalled();
  });
  it('relanza el error de Storage', async () => {
    mockUpload.mockResolvedValue({ error: { message: 'muy grande' } });
    await expect(uploadPrivateImage('u', 'housing-photos', 'u1/a.jpg')).rejects.toEqual({ message: 'muy grande' });
  });
});
