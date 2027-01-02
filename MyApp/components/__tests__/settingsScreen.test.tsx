import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockDiscoverable: any = jest.fn();
const mockUser: any = jest.fn();
const mockSaveDiscoverable: any = jest.fn();
const mockSaveNotifications: any = jest.fn();
const mockDelete: any = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: mockReplace }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Heavy: 'heavy' },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/auth', () => ({
  getCurrentUser: () => mockUser(),
  AppleConfirmationCanceledError: class extends Error {},
}));
jest.mock('../../services/settingsService', () => ({
  getNotificationsEnabled: async () => true,
  setNotificationsEnabled: (...args: any[]) => mockSaveNotifications(...args),
  getDiscoverable: () => mockDiscoverable(),
  setDiscoverable: (...args: any[]) => mockSaveDiscoverable(...args),
  getAccountAccessInfo: async () => ({ hasPassword: true }),
  deleteMyAccount: (...args: any[]) => mockDelete(...args),
}));

import { Alert } from '../../utils/alerts';
import { AppleConfirmationCanceledError } from '../../services/auth';
import SettingsScreen from '../../app/(drawer)/settings/index';
import ErrorState from '../common/ErrorState';

let tree: TestRenderer.ReactTestRenderer;
const all = (id: string) => tree.root.findAllByProps({ testID: id });
const mount = () => act(async () => { tree = TestRenderer.create(<SettingsScreen />); });

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.mockReset().mockResolvedValue({ id: 'u1' });
  mockDiscoverable.mockReset().mockResolvedValue(false);
  mockSaveDiscoverable.mockReset().mockResolvedValue(undefined);
  mockSaveNotifications.mockReset().mockResolvedValue(undefined);
  mockDelete.mockReset().mockResolvedValue({ appleAccessRemains: false });
});

describe('Configuración', () => {
  it('si no carga, ofrece reintentar en lugar de enseñar ajustes falsos', async () => {
    mockDiscoverable.mockRejectedValueOnce(new Error('sin red'));
    await mount();
    expect(all('settings-discoverable')).toHaveLength(0);
    await act(async () => { tree.root.findByType(ErrorState).props.onRetry(); });
    expect(all('settings-discoverable')[0].props.value).toBe(false);
  });

  it('sin sesión tampoco enseña ajustes', async () => {
    mockUser.mockResolvedValue(null);
    await mount();
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(1);
    expect(all('settings-discoverable')).toHaveLength(0);
  });

  it('regresa «Aparecer en sugerencias» a su lugar y avisa si no se guardó', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSaveDiscoverable.mockRejectedValue(new Error('sin red'));
    await mount();
    await act(async () => { all('settings-discoverable')[0].props.onChange(true); });
    expect(mockSaveDiscoverable).toHaveBeenCalledWith('u1', true);
    expect(all('settings-discoverable')[0].props.value).toBe(false);
    expect(alert).toHaveBeenCalled();
  });

  it('regresa «Notificaciones» a su lugar y avisa si no se guardó', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSaveNotifications.mockRejectedValue(new Error('sin red'));
    await mount();
    await act(async () => { all('settings-notifications')[0].props.onChange(false); });
    expect(mockSaveNotifications).toHaveBeenCalledWith('u1', false);
    expect(all('settings-notifications')[0].props.value).toBe(true);
    expect(alert).toHaveBeenCalledWith('Error', 'No pudimos guardar el cambio. Intenta de nuevo.');
  });

  it('pide la contraseña antes de borrar la cuenta', async () => {
    await mount();
    await act(async () => { all('settings-delete-account')[0].props.onPress(); });
    expect(all('settings-delete-confirm')[0].props.disabled).toBe(true);
    await act(async () => { all('settings-delete-password')[0].props.onChangeText('secreta'); });
    await act(async () => { all('settings-delete-confirm')[0].props.onPress(); });
    expect(mockDelete).toHaveBeenCalledWith('secreta', { skipApple: false });
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });

  it('si cancela con Apple lo explica, y al insistir borra y dice cómo quitar el acceso', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    mockDelete
      .mockRejectedValueOnce(new AppleConfirmationCanceledError())
      .mockResolvedValueOnce({ appleAccessRemains: true });
    await mount();
    await act(async () => { all('settings-delete-account')[0].props.onPress(); });
    await act(async () => { all('settings-delete-password')[0].props.onChangeText('secreta'); });
    await act(async () => { all('settings-delete-confirm')[0].props.onPress(); });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain('No confirmaste con Apple');
    await act(async () => { all('settings-delete-confirm')[0].props.onPress(); });
    expect(mockDelete).toHaveBeenLastCalledWith('secreta', { skipApple: true });
    expect(mockReplace).toHaveBeenCalledWith('/login');
    expect(alert).toHaveBeenCalledWith('Tu cuenta se eliminó', expect.stringContaining('Iniciar sesión con Apple'));
  });
});
