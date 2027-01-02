import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { AuthRetryableFetchError } from '@supabase/supabase-js';

const mockSignIn = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignUp = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignInWithIdToken = jest.fn<(...a: any[]) => Promise<any>>();
const mockSignOut = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetSession = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpdateUser = jest.fn<(...a: any[]) => Promise<any>>();
const mockReset = jest.fn<(...a: any[]) => Promise<any>>();
const mockSetSession = jest.fn<(...a: any[]) => Promise<any>>();
const mockExchange = jest.fn<(...a: any[]) => Promise<any>>();
const mockOnAuth = jest.fn<(...a: any[]) => any>();
const mockProfEq2 = jest.fn<(...a: any[]) => Promise<any>>();
const mockProfEq1 = jest.fn<(...a: any[]) => any>();
const mockProfUpdate = jest.fn<(...a: any[]) => any>();
const mockFrom = jest.fn<(...a: any[]) => any>();
const mockUnregister = jest.fn<(...a: any[]) => Promise<any>>();
const mockAppleAvailable = jest.fn<(...a: any[]) => Promise<boolean>>();
const mockAppleSignIn = jest.fn<(...a: any[]) => Promise<any>>();
const mockGoogleSignIn = jest.fn<(...a: any[]) => Promise<any>>();
let mockOS = 'ios';

jest.mock('react-native', () => ({ Platform: { get OS() { return mockOS; } } }));
jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: (...a: any[]) => mockAppleAvailable(...a),
  signInAsync: (...a: any[]) => mockAppleSignIn(...a),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('../../modules/google-sign-in/src/GoogleSignInModule', () => ({
  __esModule: true,
  default: { signInAsync: (...a: any[]) => mockGoogleSignIn(...a) },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => 'raw-nonce',
  digestStringAsync: async (_alg: string, v: string) => `hash(${v})`,
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
}));
jest.mock('expo-linking', () => ({
  createURL: (path: string) => `foreign://${path}`,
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
      setSession: (...a: any[]) => mockSetSession(...a),
      exchangeCodeForSession: (...a: any[]) => mockExchange(...a),
      onAuthStateChange: (...a: any[]) => mockOnAuth(...a),
    },
    from: (...a: any[]) => mockFrom(...a),
  },
}));

import {
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
  signInWithGoogleNative,
  isNativeGoogleSignInAvailable,
  GOOGLE_CONFIG,
  signInWithApple,
  isAppleSignInAvailable,
  getAppleRevocationCode,
  AppleConfirmationCanceledError,
  logout,
  getCurrentUser,
  subscribeToAuthChanges,
  resetPassword,
  createSessionFromUrl,
  updatePassword,
  isPasswordRecoveryPending,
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

  it('sin internet lo dice en español', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('Network request failed', 0) });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow('No hay conexión. Revisa tu internet e inténtalo de nuevo.');
  });

  it('si falla el servidor no culpa a la conexión', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('Bad Gateway', 502) });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow('No pudimos iniciar tu sesión. Inténtalo de nuevo.');
  });

  it('un código desconocido no enseña ni registra el mensaje en inglés, que puede traer el correo', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { code: 'otro', message: 'User a@b.mx not allowed' } });
    await expect(loginWithEmail('a@b.mx', 'pw')).rejects.toThrow('No pudimos iniciar tu sesión. Inténtalo de nuevo.');
    const logged = (console.error as jest.Mock).mock.calls.flat().map(String).join(' ');
    expect(logged).toContain('otro');
    expect(logged).not.toContain('a@b.mx');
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
        emailRedirectTo: 'foreign://auth-callback',
      },
    });
    expect(res).toEqual({ user, needsEmailConfirmation: false });
  });

  it('terms_version del servidor no puede ser sobrescrito por profileData', async () => {
    mockSignUp.mockResolvedValue({ data: { user, session: null }, error: null });
    await registerWithEmail('a@b.mx', 'pw', { terms_version: 'vieja' }, true);
    expect((mockSignUp.mock.calls[0][0] as any).options.data.terms_version).toBe(TERMS_VERSION);
  });

  it('quita el espacio que deja el autocompletado en el correo', async () => {
    mockSignUp.mockResolvedValue({ data: { user, session: null }, error: null });
    await registerWithEmail('a@b.mx ', 'pw', {}, true);
    expect((mockSignUp.mock.calls[0][0] as any).email).toBe('a@b.mx');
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
    await expect(signInWithGoogle('tok')).rejects.toThrow('No pudimos entrar con Google. Inténtalo de nuevo.');
  });
});

describe('signInWithGoogleNative', () => {
  beforeEach(() => {
    mockOS = 'android';
    GOOGLE_CONFIG.webClientId = 'web-id';
  });

  it('manda a Google el client ID web y el nonce hasheado, y a Supabase el original', async () => {
    mockGoogleSignIn.mockResolvedValue('idt');
    mockSignInWithIdToken.mockResolvedValue({ data: { user }, error: null });
    await expect(signInWithGoogleNative()).resolves.toBe(user);
    expect(mockGoogleSignIn).toHaveBeenCalledWith('web-id', 'hash(raw-nonce)');
    expect(mockSignInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'idt', nonce: 'raw-nonce' });
  });

  it('devuelve null si el usuario cancela', async () => {
    mockGoogleSignIn.mockRejectedValue({ code: 'ERR_GOOGLE_CANCELED' });
    await expect(signInWithGoogleNative()).resolves.toBeNull();
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it.each([
    ['ERR_GOOGLE_NO_ACCOUNT', 'No encontramos una cuenta de Google'],
    ['ERR_GOOGLE_CONFIG', 'no está disponible en esta versión'],
    ['ERR_GOOGLE_FAILED', 'No pudimos entrar con Google'],
  ])('explica en español la falla %s', async (code, message) => {
    mockGoogleSignIn.mockRejectedValue({ code, message: 'raw' });
    await expect(signInWithGoogleNative()).rejects.toThrow(message);
  });

  it('solo se ofrece en Android y con client ID web', () => {
    expect(isNativeGoogleSignInAvailable()).toBe(true);
    GOOGLE_CONFIG.webClientId = '';
    expect(isNativeGoogleSignInAvailable()).toBe(false);
    GOOGLE_CONFIG.webClientId = 'web-id';
    mockOS = 'ios';
    expect(isNativeGoogleSignInAvailable()).toBe(false);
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

describe('getAppleRevocationCode', () => {
  it('devuelve el código, sin iniciar otra sesión', async () => {
    mockAppleAvailable.mockResolvedValue(true);
    mockAppleSignIn.mockResolvedValue({ authorizationCode: 'codigo' });
    await expect(getAppleRevocationCode()).resolves.toBe('codigo');
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it('en Android no lo pide', async () => {
    mockOS = 'android';
    await expect(getAppleRevocationCode()).resolves.toBeNull();
    expect(mockAppleSignIn).not.toHaveBeenCalled();
  });

  it('distingue cancelar de una falla de Apple', async () => {
    mockAppleAvailable.mockResolvedValue(true);
    mockAppleSignIn.mockRejectedValueOnce({ code: 'ERR_REQUEST_CANCELED' });
    await expect(getAppleRevocationCode()).rejects.toBeInstanceOf(AppleConfirmationCanceledError);
    mockAppleSignIn.mockRejectedValueOnce({ code: 'ERR_REQUEST_FAILED' });
    await expect(getAppleRevocationCode()).resolves.toBeNull();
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

  it('explica en español otros errores de Apple', async () => {
    mockAppleSignIn.mockRejectedValue(new Error('apple down'));
    await expect(signInWithApple()).rejects.toThrow('No pudimos entrar con Apple. Inténtalo de nuevo.');
  });

  it('falla si Apple no devuelve identityToken', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: null });
    await expect(signInWithApple()).rejects.toThrow('Apple no devolvió un token de identidad');
  });

  it('lanza si Supabase rechaza el token', async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: 'idt' });
    mockSignInWithIdToken.mockResolvedValue({ data: {}, error: { message: 'nonce mismatch' } });
    await expect(signInWithApple()).rejects.toThrow('No pudimos entrar con Apple. Inténtalo de nuevo.');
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

  it('sin red cuenta como salida si la sesión ya no está en el teléfono', async () => {
    mockUnregister.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue({ error: { message: 'Network request failed' } });
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(logout()).resolves.toBeUndefined();
  });

  it.each([
    ['la sesión sigue activa', { data: { session: { user } }, error: null }],
    ['la sesión vencida sigue guardada', { data: { session: null }, error: { message: 'Network request failed' } }],
  ])('avisa en español si %s', async (_case, session) => {
    mockUnregister.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue({ error: { message: 'Network request failed' } });
    mockGetSession.mockResolvedValue(session);
    await expect(logout()).rejects.toThrow('No pudimos cerrar tu sesión. Revisa tu conexión');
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
    expect(mockReset).toHaveBeenCalledWith('a@b.mx', { redirectTo: 'foreign://reset-password' });
  });
  it('mapea el límite de envíos', async () => {
    mockReset.mockResolvedValue({ error: { code: 'over_email_send_rate_limit', message: 'x' } });
    await expect(resetPassword('a@b.mx')).rejects.toThrow('Demasiados intentos. Espera unos minutos.');
  });
});

describe('createSessionFromUrl', () => {
  it('establece la sesión con los tokens del fragmento y devuelve el tipo', async () => {
    mockSetSession.mockResolvedValue({ error: null });
    const type = await createSessionFromUrl(
      'foreign://reset-password#access_token=at&refresh_token=rt&expires_in=3600&type=recovery'
    );
    expect(type).toBe('recovery');
    expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'at', refresh_token: 'rt' });
    expect(isPasswordRecoveryPending()).toBe(true);
  });

  it('también lee los tokens del query', async () => {
    mockSetSession.mockResolvedValue({ error: null });
    await expect(
      createSessionFromUrl('foreign://auth-callback?access_token=at&refresh_token=rt&type=signup')
    ).resolves.toBe('signup');
  });

  it('canjea el code (PKCE)', async () => {
    mockExchange.mockResolvedValue({ error: null });
    await createSessionFromUrl('foreign://auth-callback?code=abc123');
    expect(mockExchange).toHaveBeenCalledWith('abc123');
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('lanza el error del enlace en es-MX si está mapeado', async () => {
    await expect(
      createSessionFromUrl('foreign://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid')
    ).rejects.toThrow('El enlace expiró o ya se usó. Solicita uno nuevo.');
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('no enseña error_description, que viene en inglés', async () => {
    await expect(
      createSessionFromUrl('foreign://reset-password#error=x&error_description=Email+link+is+invalid')
    ).rejects.toThrow('El enlace no es válido o ya expiró.');
  });

  it('lanza si la URL no trae tokens', async () => {
    await expect(createSessionFromUrl('foreign://reset-password')).rejects.toThrow(
      'El enlace no es válido o ya expiró.'
    );
  });

  it('lanza si setSession falla', async () => {
    mockSetSession.mockResolvedValue({ error: { message: 'bad jwt' } });
    await expect(createSessionFromUrl('foreign://x#access_token=a&refresh_token=b')).rejects.toThrow('No pudimos validar el enlace. Solicita uno nuevo.');
  });
});

describe('updatePassword', () => {
  it('actualiza la contraseña', async () => {
    await expect(updatePassword('secreto1')).resolves.toBeUndefined();
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'secreto1' });
    expect(isPasswordRecoveryPending()).toBe(false);
  });

  it('rechaza contraseñas cortas sin llamar a Supabase', async () => {
    await expect(updatePassword('123')).rejects.toThrow('La contraseña debe tener al menos 6 caracteres.');
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('mapea errores de Supabase a es-MX', async () => {
    mockUpdateUser.mockResolvedValue({ error: { code: 'same_password', message: 'same' } });
    await expect(updatePassword('secreto1')).rejects.toThrow('La contraseña nueva debe ser distinta a la anterior.');
  });
});
