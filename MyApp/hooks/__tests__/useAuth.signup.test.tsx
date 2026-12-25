import React from 'react';
import { Alert } from '../../utils/alerts';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockRegister: any = jest.fn();
const mockUpload: any = jest.fn();
const mockSavePending: any = jest.fn();
const mockUpdateProfile: any = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }), usePathname: () => '/login' }));
jest.mock('../../services/auth', () => ({
  registerWithEmail: (...a: any[]) => mockRegister(...a),
  subscribeToAuthChanges: () => () => {},
}));
jest.mock('../../services/userService', () => ({
  getUserProfile: async () => ({ uid: 'u1' }),
  createOrUpdateUserProfile: (...a: any[]) => mockUpdateProfile(...a),
}));
jest.mock('../../services/imageService', () => ({ uploadProfileImage: (...a: any[]) => mockUpload(...a) }));
jest.mock('../../services/pendingPhotoService', () => ({
  savePendingProfilePhoto: (...a: any[]) => mockSavePending(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useAuth } from '../useAuth';

let auth: ReturnType<typeof useAuth>;
const Harness = () => { auth = useAuth(); return null; };
const signup = () => act(async () => { await auth[1].signup('a@b.mx', 'secreto', { name: 'Ana', photo: 'file://foto.jpg' }, true); });
const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

beforeEach(() => {
  alertSpy.mockClear();
  mockRegister.mockReset().mockResolvedValue({ user: { id: 'u1' }, needsEmailConfirmation: false });
  mockUpload.mockReset().mockResolvedValue('https://foto');
  mockSavePending.mockReset().mockResolvedValue(true);
  mockUpdateProfile.mockReset().mockResolvedValue(undefined);
  act(() => { TestRenderer.create(<Harness />); });
});

describe('useAuth: registro con foto y sesión inmediata', () => {
  it('sube la foto y no avisa nada', async () => {
    await signup();
    expect(mockUpdateProfile).toHaveBeenCalledWith('u1', { photo: 'https://foto' });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('si falla la foto, dice que la cuenta quedó lista y la guarda para después', async () => {
    mockUpload.mockRejectedValue(new Error('red'));
    await signup();
    expect(mockSavePending).toHaveBeenCalledWith('u1', 'file://foto.jpg');
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledWith('Tu cuenta está lista', expect.stringContaining('Lo intentaremos otra vez'));
    expect(auth[0].isLoading).toBe(false);
  });

  it('si tampoco se puede guardar, manda a agregarla desde el perfil', async () => {
    mockUpload.mockRejectedValue(new Error('red'));
    mockSavePending.mockResolvedValue(false);
    await signup();
    expect(alertSpy).toHaveBeenCalledWith('Tu cuenta está lista', expect.stringContaining('desde tu perfil'));
  });

  it('si falla el registro, sí es un error de registro', async () => {
    mockRegister.mockRejectedValue(new Error('Ya existe una cuenta con ese correo.'));
    await signup();
    expect(alertSpy).toHaveBeenCalledWith('Error en Registro', 'Ya existe una cuenta con ese correo.');
    expect(mockUpload).not.toHaveBeenCalled();
  });
});
