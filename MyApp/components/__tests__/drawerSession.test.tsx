import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockLogout: any = jest.fn();
let mockSession: any;

jest.mock('expo-router', () => ({
  Redirect: () => null,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('expo-router/drawer', () => {
  const Drawer = ({ drawerContent }: any) => drawerContent();
  Drawer.Screen = () => null;
  return { Drawer };
});
jest.mock('react-native-gesture-handler', () => ({ GestureHandlerRootView: ({ children }: any) => children }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockSession }));
jest.mock('../../hooks/useCompleteProfilePrompt', () => ({ useCompleteProfilePrompt: jest.fn() }));
jest.mock('../../services/auth', () => ({ logout: () => mockLogout() }));

import { Alert } from '../../utils/alerts';
import { Redirect } from 'expo-router';
import DrawerLayout from '../../app/(drawer)/_layout';

let tree: TestRenderer.ReactTestRenderer;
const mount = () => act(async () => { tree = TestRenderer.create(<DrawerLayout />); });
const redirects = () => tree.root.findAllByType(Redirect as any);
const logoutButton = () => tree.root.findAllByProps({ testID: 'drawer-logout' })[0];

beforeEach(() => {
  mockLogout.mockReset().mockResolvedValue(undefined);
  mockSession = { user: { id: 'u1' }, userProfile: null, loading: false };
});

describe('menú: fin de la sesión', () => {
  it('manda al login si la sesión termina, también cuando no fue desde el menú', async () => {
    await mount();
    expect(redirects()).toHaveLength(0);
    mockSession = { user: null, userProfile: null, loading: false };
    act(() => { tree.update(<DrawerLayout />); });
    expect(redirects()[0].props.href).toBe('/login');
  });

  it('mientras se lee la sesión no manda a ningún lado', async () => {
    mockSession = { user: null, userProfile: null, loading: true };
    await mount();
    expect(redirects()).toHaveLength(0);
  });

  it('si no se pudo cerrar sesión lo dice y deja volver a intentar', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockLogout.mockRejectedValue(new Error('No pudimos cerrar tu sesión.'));
    await mount();
    await act(async () => { logoutButton().props.onPress(); });
    expect(alert).toHaveBeenCalledWith('No se pudo cerrar sesión', 'No pudimos cerrar tu sesión.');
    expect(logoutButton().props.loading).toBe(false);
  });
});
