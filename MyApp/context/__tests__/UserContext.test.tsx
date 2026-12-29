import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let authCb: any;
const mockProfile = jest.fn<(...a: any[]) => Promise<any>>();
const mockUploadPending = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('../../services/auth', () => ({
  subscribeToAuthChanges: (cb: any) => {
    authCb = cb;
    return () => {};
  },
}));
jest.mock('../../services/userService', () => ({ getUserProfile: (...a: any[]) => mockProfile(...a) }));
jest.mock('../../services/pendingPhotoService', () => ({
  uploadPendingProfilePhoto: (...a: any[]) => mockUploadPending(...a),
}));

import { UserProvider, useUser } from '../UserContext';

describe('UserContext: foto del registro', () => {
  it('entra sin esperar la subida y muestra la foto al terminar', async () => {
    let finish: (url: string) => void = () => {};
    mockProfile.mockResolvedValue({ uid: 'u1', name: 'Ana' });
    mockUploadPending.mockReturnValue(new Promise((resolve) => (finish = resolve)));

    const ref: { current: ReturnType<typeof useUser> | null } = { current: null };
    function Harness() {
      ref.current = useUser();
      return null;
    }
    await act(async () => {
      TestRenderer.create(<UserProvider><Harness /></UserProvider>);
    });
    await act(async () => {
      authCb({ id: 'u1', email: 'ana@test.mx' });
    });
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.userProfile?.photo).toBeUndefined();
    expect(mockUploadPending).toHaveBeenCalledWith('u1', false);

    await act(async () => finish('https://cdn/a.jpg'));
    expect(ref.current!.userProfile?.photo).toBe('https://cdn/a.jpg');
  });
});

describe('UserContext: cambio de sesión', () => {
  const mount = async () => {
    const ref: { current: ReturnType<typeof useUser> | null } = { current: null };
    function Harness() {
      ref.current = useUser();
      return null;
    }
    await act(async () => {
      TestRenderer.create(<UserProvider><Harness /></UserProvider>);
    });
    return ref;
  };

  it('descarta el perfil que llega después de cerrar sesión', async () => {
    const ref = await mount();
    let resolve!: (value: any) => void;
    mockProfile.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await act(async () => { authCb({ id: 'u1', email: 'ana@test.mx' }); });
    await act(async () => { authCb(null); });
    await act(async () => resolve({ uid: 'u1', name: 'Ana' }));
    expect(ref.current!.user).toBeNull();
    expect(ref.current!.userProfile).toBeNull();
    expect(ref.current!.loading).toBe(false);
  });

  it('si falla la recarga de la misma cuenta, conserva el perfil con su rol', async () => {
    mockUploadPending.mockResolvedValue(null);
    mockProfile.mockResolvedValueOnce({ uid: 'admin', name: 'Admin', isAdmin: true });
    const ref = await mount();
    await act(async () => authCb({ id: 'admin' }));
    mockProfile.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => authCb({ id: 'admin' }));
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.userProfile?.isAdmin).toBe(true);
  });

  it('si falla el perfil de la cuenta nueva no deja el de la anterior', async () => {
    mockUploadPending.mockResolvedValue(null);
    const ref = await mount();
    mockProfile.mockResolvedValueOnce({ uid: 'u1', name: 'Ana' });
    await act(async () => { authCb({ id: 'u1', email: 'ana@test.mx' }); });
    expect(ref.current!.userProfile?.name).toBe('Ana');
    mockProfile.mockRejectedValueOnce(new Error('red'));
    await act(async () => { authCb({ id: 'u2', email: 'beto@test.mx' }); });
    expect(ref.current!.user?.id).toBe('u2');
    expect(ref.current!.userProfile).toBeNull();
  });

  it('una carga anterior que llega tarde no regresa el perfil de antes', async () => {
    mockUploadPending.mockResolvedValue(null);
    mockProfile.mockResolvedValueOnce({ uid: 'u1', name: 'Ana', campusId: null });
    const ref = await mount();
    await act(async () => { authCb({ id: 'u1' }); });

    // La sesión se renueva y su lectura se atora; mientras, la persona guarda su campus.
    let finishOld!: (value: any) => void;
    mockProfile.mockReturnValueOnce(new Promise((r) => (finishOld = r)));
    await act(async () => { authCb({ id: 'u1' }); });
    mockProfile.mockResolvedValueOnce({ uid: 'u1', name: 'Ana', campusId: 'c1' });
    await act(async () => { await ref.current!.refreshProfile(); });
    expect(ref.current!.userProfile?.campusId).toBe('c1');

    await act(async () => finishOld({ uid: 'u1', name: 'Ana', campusId: null }));
    expect(ref.current!.userProfile?.campusId).toBe('c1');
    expect(ref.current!.loading).toBe(false);
  });

  it('si la carga más nueva falla, la anterior sí cuenta', async () => {
    mockUploadPending.mockResolvedValue(null);
    const ref = await mount();
    let finishOld!: (value: any) => void;
    mockProfile.mockReturnValueOnce(new Promise((r) => (finishOld = r)));
    await act(async () => { authCb({ id: 'u1' }); });
    mockProfile.mockRejectedValueOnce(new Error('red'));
    await act(async () => { await ref.current!.refreshProfile(); });
    await act(async () => finishOld({ uid: 'u1', name: 'Ana' }));
    expect(ref.current!.userProfile?.name).toBe('Ana');
  });
});
