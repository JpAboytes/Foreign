import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockReplace = jest.fn<(...a: any[]) => void>();
const mockCreateSession = jest.fn<(...a: any[]) => Promise<string>>();
const mockUpdatePassword = jest.fn<(...a: any[]) => Promise<void>>();
let mockUrl: string | null = null;

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('expo-linking', () => ({ useLinkingURL: () => mockUrl }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/auth', () => ({
  MIN_PASSWORD_LENGTH: 6,
  createSessionFromUrl: (...a: any[]) => mockCreateSession(...a),
  updatePassword: (...a: any[]) => mockUpdatePassword(...a),
}));
jest.mock('../common/ErrorState', () => {
  const { Text } = require('react-native');
  return ({ message }: { message: string }) => <Text>{message}</Text>;
});

import ResetPasswordScreen from '../../app/reset-password';

const render = async () => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<ResetPasswordScreen />);
  });
  return tree;
};
const byId = (tree: TestRenderer.ReactTestRenderer, id: string) => tree.root.findByProps({ testID: id });

beforeEach(() => {
  jest.resetAllMocks();
  mockUrl = 'foreign://reset-password#access_token=a&refresh_token=b&type=recovery';
});

describe('ResetPasswordScreen', () => {
  it('muestra el formulario tras validar el enlace y guarda la contraseña', async () => {
    mockCreateSession.mockResolvedValue('recovery');
    mockUpdatePassword.mockResolvedValue(undefined);
    const tree = await render();
    expect(mockCreateSession).toHaveBeenCalledWith(mockUrl);
    await act(async () => {
      byId(tree, 'reset-password-input').props.onChangeText('secreto1');
      byId(tree, 'reset-password-confirm').props.onChangeText('secreto1');
    });
    await act(async () => {
      await byId(tree, 'reset-password-submit').props.onPress();
    });
    expect(mockUpdatePassword).toHaveBeenCalledWith('secreto1');
    expect(mockReplace).toHaveBeenCalledWith('/(drawer)');
  });

  it('no guarda si las contraseñas no coinciden', async () => {
    mockCreateSession.mockResolvedValue('recovery');
    const tree = await render();
    await act(async () => {
      byId(tree, 'reset-password-input').props.onChangeText('secreto1');
      byId(tree, 'reset-password-confirm').props.onChangeText('otra123');
    });
    await act(async () => {
      await byId(tree, 'reset-password-submit').props.onPress();
    });
    expect(mockUpdatePassword).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain('Las contraseñas no coinciden.');
  });

  it('muestra el error si el enlace es inválido', async () => {
    mockCreateSession.mockRejectedValue(new Error('El enlace expiró o ya se usó. Solicita uno nuevo.'));
    const tree = await render();
    expect(byId(tree, 'reset-password-error')).toBeTruthy();
    expect(JSON.stringify(tree.toJSON())).toContain('El enlace expiró');
  });
});
