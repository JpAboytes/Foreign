import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: { SIGN_IN: 0 },
  AppleAuthenticationButtonStyle: { WHITE: 0 },
}));

import LoginForm from '../auth/LoginForm';

const onLogin = jest.fn<(e: string, p: string) => Promise<void>>();
const onReset = jest.fn<(e: string) => Promise<void>>();

const render = async () => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <LoginForm
        onLogin={onLogin}
        onGoogleLogin={jest.fn()}
        onAppleLogin={jest.fn<any>()}
        isLoading={false}
        googleEnabled={false}
        appleEnabled={false}
        onResetPassword={onReset}
      />
    );
  });
  return tree;
};
const byId = (t: TestRenderer.ReactTestRenderer, id: string) => t.root.findByProps({ testID: id });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('LoginForm: olvidé mi contraseña', () => {
  it('reusa el correo escrito, envía el enlace y muestra mensaje neutro', async () => {
    onReset.mockResolvedValue(undefined);
    const tree = await render();
    await act(async () => { byId(tree, 'login-email').props.onChangeText('a@b.mx'); });
    await act(async () => { byId(tree, 'login-forgot-password').props.onPress(); });
    expect(byId(tree, 'login-reset-email').props.value).toBe('a@b.mx');
    await act(async () => { await byId(tree, 'login-reset-submit').props.onPress(); });
    expect(onReset).toHaveBeenCalledWith('a@b.mx');
    expect(JSON.stringify(tree.toJSON())).toContain(
      'Si hay una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.'
    );
  });

  it('avisa con Alert si el correo es inválido y no envía', async () => {
    const tree = await render();
    await act(async () => { byId(tree, 'login-forgot-password').props.onPress(); });
    await act(async () => { await byId(tree, 'login-reset-submit').props.onPress(); });
    expect(onReset).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalled();
  });

  it('muestra el error con Alert si falla el envío', async () => {
    onReset.mockRejectedValue(new Error('Demasiados intentos. Espera unos minutos.'));
    const tree = await render();
    await act(async () => { byId(tree, 'login-email').props.onChangeText('a@b.mx'); });
    await act(async () => { byId(tree, 'login-forgot-password').props.onPress(); });
    await act(async () => { await byId(tree, 'login-reset-submit').props.onPress(); });
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Demasiados intentos. Espera unos minutos.');
    expect(JSON.stringify(tree.toJSON())).not.toContain('te enviamos un enlace');
  });
});

describe('LoginForm: entrar', () => {
  it('quita el espacio que deja el autocompletado en el correo, no en la contraseña', async () => {
    const tree = await render();
    await act(async () => { byId(tree, 'login-email').props.onChangeText('a@b.mx '); });
    await act(async () => { byId(tree, 'login-password').props.onChangeText('secreto '); });
    await act(async () => { byId(tree, 'login-submit').props.onPress(); });
    expect(onLogin).toHaveBeenCalledWith('a@b.mx', 'secreto ');
  });
});
