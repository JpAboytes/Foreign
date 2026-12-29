import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockPathname = '/login';
let mockEmit: (user: any) => Promise<void>;
const mockGetProfile: any = jest.fn();
const mockAcceptTerms: any = jest.fn();
let mockRecoveryPending = false;
const mockLogin: any = jest.fn();
const mockGoogle: any = jest.fn();
const mockRouter = { replace: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => mockPathname }));
jest.mock('../../services/auth', () => ({
  TERMS_VERSION: 'v1',
  acceptTerms: () => mockAcceptTerms(),
  isPasswordRecoveryPending: () => mockRecoveryPending,
  loginWithEmail: () => mockLogin(),
  signInWithGoogleNative: () => mockGoogle(),
  subscribeToAuthChanges: (cb: any) => {
    mockEmit = cb;
    return () => {};
  },
}));
jest.mock('../../services/userService', () => ({ getUserProfile: (...a: any[]) => mockGetProfile(...a) }));
jest.mock('../../services/imageService', () => ({ uploadProfileImage: jest.fn() }));
jest.mock('../../services/pendingPhotoService', () => ({ savePendingProfilePhoto: jest.fn() }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useAuth } from '../useAuth';

let auth: ReturnType<typeof useAuth>;
const Harness = () => { auth = useAuth(); return null; };
const profile = { uid: 'u1', termsAcceptedAt: 'x', termsVersion: 'v1' };
let tree: TestRenderer.ReactTestRenderer;
const mount = (pathname: string) => {
  mockPathname = pathname;
  act(() => { tree = TestRenderer.create(<Harness />); });
};
const emit = () => act(async () => { await mockEmit({ id: 'u1' }); });

beforeEach(() => {
  mockRouter.replace.mockReset();
  mockRecoveryPending = false;
  mockLogin.mockReset().mockResolvedValue({ id: 'u1' });
  mockGoogle.mockReset();
  mockGetProfile.mockReset().mockResolvedValue(profile);
});

describe('useAuth: redirección al entrar', () => {
  it('desde el login manda al feed', async () => {
    mount('/login');
    await emit();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(drawer)/(tabs)/feed');
  });

  it('un segundo evento de sesión no saca de la pantalla que ya se abrió', async () => {
    mount('/login');
    await emit();
    mockPathname = '/extra/completeProfile';
    act(() => { tree.update(<Harness />); });
    await emit();
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it('una respuesta que llega con el login ya cerrado se ignora', async () => {
    let resolve!: (value: any) => void;
    mockGetProfile.mockReturnValue(new Promise((r) => { resolve = r; }));
    mount('/login');
    const pending = mockEmit({ id: 'u1' });
    act(() => tree.unmount());
    await act(async () => { resolve(profile); await pending; });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('un perfil que llega después de cerrar sesión no regresa a la app', async () => {
    mount('/extra/chat');
    let resolve!: (value: any) => void;
    mockGetProfile.mockReturnValue(new Promise((r) => { resolve = r; }));
    const pending = mockEmit({ id: 'u1' });
    await act(async () => { await mockEmit(null); });
    mockPathname = '/login';
    act(() => { tree.update(<Harness />); });
    await act(async () => { resolve(profile); await pending; });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(auth[0].user).toBeNull();
    expect(auth[0].userProfile).toBeNull();
  });

  it('si la sesión termina mientras se aceptan los términos, no entra a la app', async () => {
    mockGetProfile.mockResolvedValue({ ...profile, termsAcceptedAt: null });
    mount('/login');
    await emit();
    let resolve!: () => void;
    mockAcceptTerms.mockReturnValue(new Promise<void>((r) => { resolve = r; }));
    let accepting!: Promise<void>;
    act(() => { accepting = auth[1].acceptTerms(); });
    await act(async () => { await mockEmit(null); });
    await act(async () => { resolve(); await accepting; });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(auth[0].user).toBeNull();
  });

  it('si falla el perfil de otra cuenta, no hereda los permisos de la anterior', async () => {
    mockGetProfile.mockResolvedValueOnce({ ...profile, isAdmin: true });
    mount('/extra/chat');
    await emit();
    expect(auth[0].isAdmin).toBe(true);
    mockGetProfile.mockRejectedValueOnce(new Error('red'));
    await act(async () => { await mockEmit({ id: 'u2' }); });
    expect(auth[0]).toEqual({ user: { id: 'u2' }, userProfile: null, isLoading: false, isAdmin: false });
  });

  it('el regreso de Google en Android también entra', async () => {
    mount('/oauthredirect');
    await emit();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(drawer)/(tabs)/feed');
  });

  it('sin términos se queda en el login sin volver a abrirlo', async () => {
    mockGetProfile.mockResolvedValue({ ...profile, termsAcceptedAt: null });
    mount('/login');
    await emit();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('sin términos, el regreso de Google va al login para aceptarlos', async () => {
    mockGetProfile.mockResolvedValue({ ...profile, termsAcceptedAt: null });
    mount('/oauthredirect');
    await emit();
    expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  });

  it('abrir el chat no regresa al feed', async () => {
    mount('/extra/chat');
    await emit();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('un enlace de recuperación no saca de la pantalla de contraseña nueva', async () => {
    mockRecoveryPending = true;
    mount('/login');
    await emit();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('quien se sale de la recuperación y entra con su contraseña llega al feed', async () => {
    mockRecoveryPending = true;
    mount('/login');
    await emit();
    await act(async () => { await auth[1].login('a@b.mx', 'secreta'); });
    await emit();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(drawer)/(tabs)/feed');
  });

  it('un intento fallido o cancelado no cuenta como entrada durante la recuperación', async () => {
    mockRecoveryPending = true;
    mount('/login');
    mockLogin.mockRejectedValue(new Error('Correo o contraseña incorrectos.'));
    await act(async () => { await auth[1].login('a@b.mx', 'mala'); });
    await emit();
    mockGoogle.mockResolvedValue(null);
    await act(async () => { await auth[1].loginWithGoogleNative(); });
    await emit();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
