import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockGetUser = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetSession = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignInWithPassword = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignOut = jest.fn<(...a: any[]) => Promise<any>>();
const mockInvoke = jest.fn<(...a: any[]) => Promise<any>>();
const mockRpc = jest.fn<(...a: any[]) => Promise<any>>();

jest.mock('../supabase/client', () => ({
  supabase: {
    auth: {
      getUser: (...a: any[]) => mockGetUser(...a),
      getSession: (...a: any[]) => mockGetSession(...a),
      signInWithPassword: (...a: any[]) => mockSignInWithPassword(...a),
      signOut: (...a: any[]) => mockSignOut(...a),
    },
    functions: { invoke: (...a: any[]) => mockInvoke(...a) },
    rpc: (...a: any[]) => mockRpc(...a),
  },
}));

const mockAppleCode = jest.fn<() => Promise<string | null>>();
jest.mock('../auth', () => ({ getAppleRevocationCode: () => mockAppleCode() }));

import { deleteMyAccount } from '../settingsService';

const emailUser = { email: 'a@b.mx', identities: [{ provider: 'email' }] };
const appleUser = { email: 'a@b.mx', identities: [{ provider: 'apple' }] };
const googleUser = { email: 'a@b.mx', identities: [{ provider: 'google' }] };

describe('deleteMyAccount', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockSignOut.mockResolvedValue({ error: null });
    mockSignInWithPassword.mockResolvedValue({ error: null });
    mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('reautentica con contraseña, invoca delete-account sin user_id y cierra la sesión local', async () => {
    mockGetUser.mockResolvedValue({ data: { user: emailUser } });
    await deleteMyAccount('secreto');
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: 'a@b.mx', password: 'secreto' });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    const [name, options] = mockInvoke.mock.calls[0];
    expect(name).toBe('delete-account');
    expect(options).not.toHaveProperty('body');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('exige contraseña a quien entró con correo', async () => {
    mockGetUser.mockResolvedValue({ data: { user: emailUser } });
    await expect(deleteMyAccount()).rejects.toThrow('Ingresa tu contraseña');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('no borra nada si la contraseña es incorrecta', async () => {
    mockGetUser.mockResolvedValue({ data: { user: emailUser } });
    mockSignInWithPassword.mockResolvedValue({
      error: Object.assign(new Error('Invalid login credentials'), { code: 'invalid_credentials' }),
    });
    await expect(deleteMyAccount('mal')).rejects.toThrow('Contraseña incorrecta.');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it.each([
    ['sin internet', new Error('Network request failed')],
    ['con demasiados intentos', Object.assign(new Error('rate limit'), { code: 'over_request_rate_limit' })],
  ])('%s no dice que la contraseña es incorrecta ni borra nada', async (_caso, error) => {
    mockGetUser.mockResolvedValue({ data: { user: emailUser } });
    mockSignInWithPassword.mockResolvedValue({ error });
    await expect(deleteMyAccount('secreto')).rejects.toThrow('No pudimos verificar tu contraseña');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('con Apple manda el código y avisa si el servidor revocó el acceso', async () => {
    mockGetUser.mockResolvedValue({ data: { user: appleUser } });
    mockAppleCode.mockResolvedValue('codigo');
    mockInvoke.mockResolvedValue({ data: { ok: true, apple: 'revoked' }, error: null });
    await expect(deleteMyAccount()).resolves.toEqual({ appleAccessRemains: false });
    expect(mockInvoke.mock.calls[0][1]).toEqual({ method: 'POST', body: { apple_authorization_code: 'codigo' } });
  });

  it('si no hay código o el servidor no revocó, borra la cuenta y avisa que falta quitar el acceso', async () => {
    mockGetUser.mockResolvedValue({ data: { user: appleUser } });
    mockAppleCode.mockResolvedValue(null);
    await expect(deleteMyAccount()).resolves.toEqual({ appleAccessRemains: true });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it('si cancela la confirmación de Apple no borra nada, salvo que pida seguir sin ella', async () => {
    mockGetUser.mockResolvedValue({ data: { user: appleUser } });
    mockAppleCode.mockRejectedValue(new Error('cancelado'));
    await expect(deleteMyAccount()).rejects.toThrow('cancelado');
    expect(mockInvoke).not.toHaveBeenCalled();
    await expect(deleteMyAccount(undefined, { skipApple: true })).resolves.toEqual({ appleAccessRemains: true });
    expect(mockAppleCode).toHaveBeenCalledTimes(1);
  });

  it('con Google no pide contraseña ni confirmación de Apple', async () => {
    mockGetUser.mockResolvedValue({ data: { user: googleUser } });
    await deleteMyAccount();
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
    expect(mockAppleCode).not.toHaveBeenCalled();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it('si el servidor no responde quién es, pide la contraseña según la sesión guardada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('red') });
    mockGetSession.mockResolvedValue({ data: { session: { user: emailUser } } });
    await expect(deleteMyAccount()).rejects.toThrow('Ingresa tu contraseña');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('sin poder saber la cuenta no borra nada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('red') });
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await expect(deleteMyAccount('secreto')).rejects.toThrow('No pudimos verificar tu cuenta');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('si la función falla, lanza error y conserva la sesión', async () => {
    mockGetUser.mockResolvedValue({ data: { user: googleUser } });
    mockInvoke.mockResolvedValue({ data: null, error: new Error('500') });
    await expect(deleteMyAccount()).rejects.toThrow('No se pudo eliminar la cuenta');
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
