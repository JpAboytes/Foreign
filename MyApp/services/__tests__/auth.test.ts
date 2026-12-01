import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockSignIn = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignUp = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignInWithIdToken = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignOut = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetSession = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpdateUser = jest.fn<(...a: any[]) => Promise<any>>();
const mockReset = jest.fn<(...a: any[]) => Promise<any>>();
const mockOnAuth = jest.fn<(...a: any[]) => any>();
const mockProfEq2 = jest.fn<(...a: any[]) => Promise<any>>();
const mockProfEq1 = jest.fn<(...a: any[]) => any>();
const mockProfUpdate = jest.fn<(...a: any[]) => any>();
const mockFrom = jest.fn<(...a: any[]) => any>();
const mockUnregister = jest.fn<(...a: any[]) => Promise<any>>();
const mockAppleAvailable = jest.fn<(...a: any[]) => Promise<boolean>>();
const mockAppleSignIn = jest.fn<(...a: any[]) => Promise<any>>();
let mockOS = 'ios';

jest.mock('react-native', () => ({ Platform: { get OS() { return mockOS; } } }));
jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: (...a: any[]) => mockAppleAvailable(...a),
  signInAsync: (...a: any[]) => mockAppleSignIn(...a),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => 'raw-nonce',
  digestStringAsync: async (_alg: string, v: string) => `hash(${v})`,
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
}));
jest.mock('../pushService', () => ({ unregisterPushToken: (...a: any[]) => mockUnregister(...a) }));
jest.mock('../supabase/client', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...a: any[]) => mockSignIn(...a),
      signUp: (...a: any[]) => mockSignUp(...a),
      signInWithIdToken: (...a: any[]) => mockSignInWithIdToken(...a),
      signOut: (...a: any[]) => mockSignOut(...a),
      getSession: (...a: any[]) => mockGetSession(...a),
      updateUser: (...a: any[]) => mockUpdateUser(...a),
      resetPasswordForEmail: (...a: any[]) => mockReset(...a),
      onAuthStateChange: (...a: any[]) => mockOnAuth(...a),
    },
    from: (...a: any[]) => mockFrom(...a),
  },
}));

import {
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
  signInWithApple,
  isAppleSignInAvailable,
  logout,
  getCurrentUser,
  subscribeToAuthChanges,
  resetPassword,
  TERMS_VERSION,
} from '../auth';

const user = { id: 'u1' };

beforeEach(() => {
  jest.resetAllMocks();
  mockOS = 'ios';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockProfEq1.mockReturnValue({ eq: mockProfEq2 });
  mockProfEq2.mockResolvedValue({ error: null });
  mockProfUpdate.mockReturnValue({ eq: mockProfEq1 });
  mockFrom.mockReturnValue({ update: mockProfUpdate });
  mockUpdateUser.mockResolvedValue({ error: null });
});

describe('loginWithEmail', () => {
  it('llama signInWithPassword y devuelve el usuario', async () => {
    mockSignIn.mockResolvedValue({ data: { user }, error: null });
    await expect(loginWithEmail('a@b.mx', 'pw')).resolves.toBe(user);
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'a@b.mx', password: 'pw' });
  });

  it.each([
    ['invalid_credentials', 'Correo o contraseña incorrectos.'],
    ['email_not_confirmed', 'Confirma tu correo antes de iniciar sesión.'],
  ])('mapea el código %s a es-MX', async (code, msg) => {
    mockSignIn.mockResolvedValue({ data: {}, error: { code, message: 'english' } });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow(msg);
  });

  it('usa el mensaje original si el código no está mapeado', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { code: 'otro', message: 'boom' } });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow('boom');
  });

  it('usa el texto por defecto si no hay código ni mensaje', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: '' } });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow('Error al iniciar sesión');
  });
});

describe('registerWithEmail', () => {
  it('manda los metadatos del perfil y indica que no requiere confirmación con sesión', async () => {
    mockSignUp.mockResolvedValue({ data: { user, session: { access_token: 't' } }, error: null });
    const res = await registerWithEmail(
      'a@b.mx', 'pw',
      { name: 'Ana', university: 'UNAM', origin: 'Oaxaca', interests: ['cine'] },
      true
    );
    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'a@b.mx',
      password: 'pw',
      options: {
        data: { name: 'Ana', university: 'UNAM', origin: 'Oaxaca', interests: ['cine'], terms_version: TERMS_VERSION },
      },
    });
    expect(res).toEqual({ user, needsEmailConfirmation: false });
  });

  it('terms_version del servidor no puede ser sobrescrito por profileData', async () => {
    mockSignUp.mockResolvedValue({ data: { user, session: null }, error: null });
    await registerWithEmail('a@b.mx', 'pw', { terms_version: 'vieja' }, true);
    expect((mockSignUp.mock.calls[0][0] as any).options.data.terms_version).toBe(TERMS_VERSION);
  });

  it('mapea user_already_exists y weak_password', async () => {
    mockSignUp.mockResolvedValue({ data: {}, error: { code: 'user_already_exists', message: 'x' } });
    await expect(registerWithEmail('a@b.mx', 'pw', {}, true)).rejects.toThrow('Ya existe una cuenta con ese correo.');
    mockSignUp.mockResolvedValue({ data: {}, error: { code: 'weak_password', message: 'x' } });
    await expect(registerWithEmail('a@b.mx', 'pw', {}, true)).rejects.toThrow('La contraseña es demasiado débil.');
  });
});

describe('signInWithGoogle', () => {
  it('usa signInWithIdToken con provider google y nonce', async () => {
    mockSignInWithIdToken.mockResolvedValue({ data: { user }, error: null });
    await expect(signInWithGoogle('tok', 'n')).resolves.toBe(user);
    expect(mockSignInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'tok', nonce: 'n' });
  });

  it('lanza el error de Supabase', async () => {
    mockSignInWithIdToken.mockResolvedValue({ data: {}, error: { message: 'bad token' } });
    await expect(signInWithGoogle('tok')).rejects.toThrow('bad token');
  });
});

describe('isAppleSignInAvailable', () => {
  it('es false fuera de iOS sin consultar a Apple', async () => {
    mockOS = 'android';
    await expect(isAppleSignInAvailable()).resolves.toBe(false);
    expect(mockAppleAvailable).not.toHaveBeenCalled();
  });

  it('en iOS devuelve lo que diga Apple', async () => {
    mockAppleAvailable.mockResolvedValue(true);
    await expect(isAppleSignInAvailable()).resolves.toBe(true);
  });
});

describe('signInWithApple', () => {
  it('manda el nonce hasheado a Apple y el original a Supabase, y guarda el nombre', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: 'idt', fullName: { givenName: 'Ana', familyName: 'Pérez' } });
    mockSignInWithIdToken.mockResolvedValue({ data: { user }, error: null });
    await expect(signInWithApple()).resolves.toBe(user);
    expect((mockAppleSignIn.mock.calls[0][0] as any).nonce).toBe('hash(raw-nonce)');
    expect(mockSignInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'idt', nonce: 'raw-nonce' });
    expect(mockUpdateUser).toHaveBeenCalledWith({ data: { full_name: 'Ana Pérez' } });
    expect(mockFrom).toHaveBeenCalledWith('profiles');
    expect(mockProfUpdate).toHaveBeenCalledWith({ name: 'Ana Pérez' });
    expect(mockProfEq1).toHaveBeenCalledWith('id', 'u1');
    expect(mockProfEq2).toHaveBeenCalledWith('name', '');
  });

  it('no toca el perfil si Apple no manda nombre', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: 'idt', fullName: null });
    mockSignInWithIdToken.mockResolvedValue({ data: { user }, error: null });
    await signInWithApple();
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('devuelve null si el usuario cancela', async () => {
    mockAppleSignIn.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' });
    await expect(signInWithApple()).resolves.toBeNull();
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it('propaga otros errores de Apple', async () => {
    mockAppleSignIn.mockRejectedValue(new Error('apple down'));
    await expect(signInWithApple()).rejects.toThrow('apple down');
  });

  it('falla si Apple no devuelve identityToken', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: null });
    await expect(signInWithApple()).rejects.toThrow('Apple no devolvió un token de identidad');
  });

  it('lanza si Supabase rechaza el token', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: 'idt' });
    mockSignInWithIdToken.mockResolvedValue({ data: {}, error: { message: 'nonce mismatch' } });
    await expect(signInWithApple()).rejects.toThrow('nonce mismatch');
  });
});

describe('logout', () => {
  it('desregistra el push token antes de cerrar sesión', async () => {
    const order: string[] = [];
    mockUnregister.mockImplementation(async () => { order.push('push'); });
    mockSignOut.mockImplementation(async () => { order.push('signOut'); return { error: null }; });
    await logout();
    expect(order).toEqual(['push', 'signOut']);
  });

  it('cierra sesión aunque falle el desregistro del push token', async () => {
    mockUnregister.mockRejectedValue(new Error('push'));
    mockSignOut.mockResolvedValue({ error: null });
    await expect(logout()).resolves.toBeUndefined();
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('lanza si signOut devuelve error', async () => {
    mockUnregister.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue({ error: { message: 'net' } });
    await expect(logout()).rejects.toThrow('net');
  });
});

describe('getCurrentUser', () => {
  it('devuelve el usuario de la sesión', async () => {
    mockGetSession.mockResolvedValue({ data: { session: { user } } });
    await expect(getCurrentUser()).resolves.toBe(user);
  });
  it('devuelve null sin sesión', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await expect(getCurrentUser()).resolves.toBeNull();
  });
});

describe('subscribeToAuthChanges', () => {
  it('difiere el callback y permite cancelar la suscripción', () => {
    jest.useFakeTimers();
    const unsubscribe = jest.fn();
    let handler: any;
    mockOnAuth.mockImplementation((h: any) => { handler = h; return { data: { subscription: { unsubscribe } } }; });
    const cb = jest.fn();
    const off = subscribeToAuthChanges(cb);
    handler('SIGNED_IN', { user });
    expect(cb).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(cb).toHaveBeenCalledWith(user);
    handler('SIGNED_OUT', null);
    jest.runAllTimers();
    expect(cb).toHaveBeenLastCalledWith(null);
    off();
    expect(unsubscribe).toHaveBeenCalled();
    jest.useRealTimers();
  });
});

describe('resetPassword', () => {
  it('pide el correo de recuperación', async () => {
    mockReset.mockResolvedValue({ error: null });
    await resetPassword('a@b.mx');
    expect(mockReset).toHaveBeenCalledWith('a@b.mx');
  });
  it('mapea el límite de envíos', async () => {
    mockReset.mockResolvedValue({ error: { code: 'over_email_send_rate_limit', message: 'x' } });
    await expect(resetPassword('a@b.mx')).rejects.toThrow('Demasiados intentos. Espera unos minutos.');
  });
});
