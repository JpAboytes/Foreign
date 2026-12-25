import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { Modal, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: ({ children }: any) => children },
  FadeIn: { duration: () => undefined },
}));
jest.mock('react-native-screens', () => ({ FullWindowOverlay: ({ children }: any) => children }));

import { Alert, currentAlert, dismissAlert } from '../../../utils/alerts';
import AlertHost from '../AlertHost';
import Button from '../Button';
import DialogCard from '../DialogCard';

const originalOS = Platform.OS;
let tree: TestRenderer.ReactTestRenderer;
const mount = (os: typeof Platform.OS) => {
  Platform.OS = os;
  act(() => { tree = TestRenderer.create(<AlertHost />); });
};
const visible = () => {
  if (!currentAlert()) return [];
  return tree.root.findAllByType(Button).map((b) => b.props.title);
};
const button = (title: string) => tree.root.findAllByType(Button).find((b) => b.props.title === title)!;

afterEach(() => {
  act(() => {
    while (currentAlert()) {
      dismissAlert(currentAlert()!);
    }
    tree.unmount();
  });
  Platform.OS = originalOS;
});

describe.each(['ios', 'android'] as const)('avisos en %s', (os) => {
  it('sin botones se cierra con «Entendido»', () => {
    mount(os);
    act(() => Alert.alert('No se pudo', 'Revisa tu conexión.'));
    expect(visible()).toEqual(['Entendido']);
    act(() => button('Entendido').props.onPress());
    expect(currentAlert()).toBeNull();
  });

  it('muestra uno a la vez, y el que abre un botón sale después', () => {
    mount(os);
    act(() => {
      Alert.alert('¿Borrar?', undefined, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => Alert.alert('Listo') },
      ]);
    });
    expect(visible()).toEqual(['Cancelar', 'Borrar']);
    expect(button('Borrar').props.variant).toBe('danger');
    act(() => button('Borrar').props.onPress());
    expect(currentAlert()?.title).toBe('Listo');
  });

  it('en un menú, cancelar va al final', () => {
    mount(os);
    act(() => {
      Alert.alert('Mensaje', undefined, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Reportar' },
        { text: 'Bloquear usuario', style: 'destructive' },
      ]);
    });
    expect(visible()).toEqual(['Reportar', 'Bloquear usuario', 'Cancelar']);
  });

  it('tocar afuera solo cierra si se puede cancelar', () => {
    mount(os);
    const outside = () => tree.root.findByType(DialogCard).props.onPressOutside;
    act(() => Alert.alert('No se pudo'));
    expect(outside()).toBeUndefined();
    act(() => button('Entendido').props.onPress());
    act(() => Alert.alert('¿Borrar?', undefined, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar' }]));
    act(() => outside()());
    expect(currentAlert()).toBeNull();
  });

  it('un segundo toque no repite la acción', () => {
    mount(os);
    const onPress = jest.fn();
    act(() => Alert.alert('¿Seguro?', undefined, [{ text: 'Sí', onPress }]));
    const press = button('Sí').props.onPress;
    act(() => { press(); press(); });
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

it('atrás en Android equivale a cancelar, y sin cancelar no cierra', () => {
  mount('android');
  const cancel = jest.fn();
  const back = () => act(() => tree.root.findByType(Modal).props.onRequestClose());
  act(() => Alert.alert('¿Salir?', undefined, [{ text: 'Seguir', style: 'cancel', onPress: cancel }, { text: 'Salir' }]));
  back();
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(currentAlert()).toBeNull();

  const options = [{ text: 'Uno' }, { text: 'Dos' }];
  act(() => Alert.alert('Elige', undefined, options));
  back();
  expect(currentAlert()?.title).toBe('Elige');
  act(() => button('Uno').props.onPress());
});
