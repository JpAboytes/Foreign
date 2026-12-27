import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockLogin: any = jest.fn();
const mockRegister: any = jest.fn();
let mockAuthCb: (user: any) => void = () => {};

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }), usePathname: () => '/login' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-auth-session/providers/google', () => ({ useIdTokenAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: {},
  AppleAuthenticationButtonStyle: {},
}));
jest.mock('../../services/auth', () => ({
  GOOGLE_CONFIG: {},
  TERMS_VERSION: '1',
  TERMS_URL: 'https://terminos',
  PRIVACY_URL: 'https://privacidad',
  isAppleSignInAvailable: async () => false,
  isNativeGoogleSignInAvailable: () => false,
  usesNativeGoogleSignIn: () => true,
  resetPassword: jest.fn(),
  loginWithEmail: (...a: any[]) => mockLogin(...a),
  registerWithEmail: (...a: any[]) => mockRegister(...a),
  subscribeToAuthChanges: (cb: any) => {
    mockAuthCb = cb;
    return () => {};
  },
}));
jest.mock('../../services/userService', () => ({ getUserProfile: jest.fn() }));
jest.mock('../../services/imageService', () => ({ uploadProfileImage: jest.fn() }));
jest.mock('../../services/pendingPhotoService', () => ({ savePendingProfilePhoto: async () => true }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../auth/ImagePicker', () => () => null);
jest.mock('../profile/OriginStatePicker', () => () => null);
jest.mock('../profile/InterestChips', () => () => null);
jest.mock('../profile/CampusPicker', () => 'CampusPicker');

import LoginScreen from '../../app/login';

let tree: TestRenderer.ReactTestRenderer;
const all = (testID: string) => tree.root.findAllByProps({ testID });
const byId = (testID: string) => all(testID)[0]!;
const type = (testID: string, text: string) => act(async () => byId(testID).props.onChangeText(text));
const press = (testID: string) => act(async () => { byId(testID).props.onPress(); });
const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

const deferred = () => {
  let resolve!: (value: any) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<any>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const fillSignup = async () => {
  await press('auth-tab-signup');
  await type('signup-name', 'Ana');
  await type('signup-email', 'ana@x.mx');
  await type('signup-password', 'secreto');
  await type('signup-confirm-password', 'secreto');
  await act(async () => byId('signup-university').props.onChange({ campusId: null, university: 'UABC' }));
  await press('signup-terms-checkbox');
};

beforeEach(async () => {
  alertSpy.mockClear();
  mockLogin.mockReset();
  mockRegister.mockReset();
  await act(async () => { tree = TestRenderer.create(<LoginScreen />); });
  // Mientras se revisa si ya hay sesión no sale el formulario.
  expect(all('login-email')).toHaveLength(0);
  await act(async () => mockAuthCb(null));
});

describe('entrada: lo escrito no se pierde', () => {
  it('si falla el login, se quedan el correo y la contraseña', async () => {
    const request = deferred();
    mockLogin.mockReturnValue(request.promise);
    await type('login-email', 'ana@x.mx');
    await type('login-password', 'secreto');
    await press('login-submit');
    expect(all('login-submit')).toHaveLength(0);
    await act(async () => request.reject(new Error('Sin conexión')));
    expect(alertSpy).toHaveBeenCalledWith('Error en Login', 'Sin conexión');
    expect(byId('login-email').props.value).toBe('ana@x.mx');
    expect(byId('login-password').props.value).toBe('secreto');
    expect(all('login-submit').length).toBeGreaterThan(0);
  });

  it('si falla el registro, el formulario sigue lleno aunque se toque la otra pestaña mientras espera', async () => {
    const request = deferred();
    mockRegister.mockReturnValue(request.promise);
    await fillSignup();
    await press('signup-submit');
    expect(mockRegister).toHaveBeenCalledTimes(1);
    await press('auth-tab-login');
    await act(async () => request.reject(new Error('Ya existe una cuenta con ese correo.')));
    expect(alertSpy).toHaveBeenCalledWith('Error en Registro', 'Ya existe una cuenta con ese correo.');
    expect(byId('signup-name').props.value).toBe('Ana');
    expect(byId('signup-email').props.value).toBe('ana@x.mx');
    expect(byId('signup-university').props.value).toEqual({ campusId: null, university: 'UABC' });
  });

  it('al crear la cuenta, el formulario queda vacío para no mandarla dos veces', async () => {
    mockRegister.mockResolvedValue({ user: { id: 'u1' }, needsEmailConfirmation: true });
    await fillSignup();
    await press('signup-submit');
    expect(alertSpy).toHaveBeenCalledWith('Confirma tu correo', expect.anything());
    expect(byId('signup-email').props.value).toBe('');
  });
});
