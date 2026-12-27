import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockReplace = jest.fn<(path: string) => void>();
const mockCreateSession = jest.fn<(url: string) => Promise<string>>();
const mockListeners = new Set<(event: { url: string }) => void>();
let mockLastUrl: string | null = null;

// El hook de expo-linking es el real; solo se simula lo nativo.
jest.mock('expo-modules-core', () => {
  const actual = jest.requireActual<typeof import('expo-modules-core')>('expo-modules-core');
  const linking = {
    getLinkingURL: () => mockLastUrl,
    addListener: (_event: string, listener: (event: { url: string }) => void) => {
      mockListeners.add(listener);
      return { remove: () => mockListeners.delete(listener) };
    },
  };
  return {
    ...actual,
    requireNativeModule: (name: string) => (name === 'ExpoLinking' ? linking : actual.requireNativeModule(name)),
  };
});
jest.mock('expo-router', () => {
  const router = { replace: (path: string) => mockReplace(path) };
  return { useRouter: () => router };
});
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/auth', () => ({
  MIN_PASSWORD_LENGTH: 6,
  createSessionFromUrl: (url: string) => mockCreateSession(url),
  updatePassword: jest.fn(),
}));
jest.mock('../common/ErrorState', () => {
  const { Text } = require('react-native');
  return ({ message }: { message: string }) => <Text>{message}</Text>;
});

import AuthCallbackScreen from '../../app/auth-callback';
import ResetPasswordScreen from '../../app/reset-password';

const RECOVERY = 'foreign://reset-password#access_token=a&refresh_token=b&type=recovery';
const SIGNUP = 'foreign://auth-callback#access_token=a&refresh_token=b&type=signup';

let tree: TestRenderer.ReactTestRenderer;
const open = async (screen: React.ReactElement) => {
  await act(async () => {
    tree = TestRenderer.create(screen);
  });
};
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const shows = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;

beforeEach(() => {
  jest.useFakeTimers();
  mockReplace.mockReset();
  mockCreateSession.mockReset();
  mockListeners.clear();
  mockLastUrl = null;
  // La app se abrió desde su ícono: el sistema no tiene un enlace de arranque.
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
});

afterEach(async () => {
  await act(async () => tree.unmount());
  jest.useRealTimers();
});

describe('enlaces de correo con la app ya abierta', () => {
  it('recuperar contraseña muestra el formulario', async () => {
    mockCreateSession.mockResolvedValue('recovery');
    mockLastUrl = RECOVERY;
    await open(<ResetPasswordScreen />);
    await wait(3000);
    expect(mockCreateSession).toHaveBeenCalledTimes(1);
    expect(mockCreateSession).toHaveBeenCalledWith(RECOVERY);
    expect(shows('reset-password-form')).toBe(true);
  });

  it('confirmar el correo entra a la app', async () => {
    mockCreateSession.mockResolvedValue('signup');
    mockLastUrl = SIGNUP;
    await open(<AuthCallbackScreen />);
    await wait(3000);
    expect(mockCreateSession).toHaveBeenCalledTimes(1);
    expect(mockCreateSession).toHaveBeenCalledWith(SIGNUP);
    expect(mockReplace).toHaveBeenCalledWith('/(drawer)');
    expect(shows('auth-callback-error')).toBe(false);
  });

  it('un enlace nuevo reemplaza al vencido sin salir de la pantalla', async () => {
    mockCreateSession.mockRejectedValueOnce(new Error('El enlace expiró o ya se usó.'));
    mockLastUrl = `${RECOVERY}&viejo=1`;
    await open(<ResetPasswordScreen />);
    expect(shows('reset-password-error')).toBe(true);

    mockCreateSession.mockResolvedValue('recovery');
    await act(async () => mockListeners.forEach((listener) => listener({ url: RECOVERY })));
    expect(mockCreateSession).toHaveBeenLastCalledWith(RECOVERY);
    expect(shows('reset-password-form')).toBe(true);
  });

  it('sin enlace, pide abrirlo desde el correo', async () => {
    await open(<ResetPasswordScreen />);
    await wait(3000);
    expect(mockCreateSession).not.toHaveBeenCalled();
    expect(shows('reset-password-error')).toBe(true);
  });
});
