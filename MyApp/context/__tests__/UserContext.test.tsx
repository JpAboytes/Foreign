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
