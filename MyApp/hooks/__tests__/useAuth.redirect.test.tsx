import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockPathname = '/login';
let mockEmit: (user: any) => Promise<void>;
const mockGetProfile: any = jest.fn();
const mockRouter = { replace: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => mockPathname }));
jest.mock('../../services/auth', () => ({
  TERMS_VERSION: 'v1',
  isPasswordRecoveryPending: () => false,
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
});
