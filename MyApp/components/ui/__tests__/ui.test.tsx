import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, MaterialCommunityIcons: icon };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

import EmptyState from '../../common/EmptyState';
import Button from '../Button';
import Field from '../Field';
import IconButton from '../IconButton';
import Postcard from '../Postcard';
import RouteLine from '../RouteLine';

const render = (element: React.ReactElement) => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(element);
  });
  return tree;
};
const text = (tree: TestRenderer.ReactTestRenderer) => JSON.stringify(tree.toJSON());

describe('piezas compartidas', () => {
  it('Button avisa que está ocupado y no se puede tocar mientras carga', () => {
    const tree = render(<Button title="Enviar" onPress={jest.fn()} loading testID="enviar" />);
    const button = tree.root.findAllByProps({ testID: 'enviar', accessibilityRole: 'button' })[0];
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(button.props.accessibilityLabel).toBe('Enviar');
  });

  it('IconButton expone su etiqueta', () => {
    const tree = render(<IconButton icon="add" accessibilityLabel="Crear postal" onPress={jest.fn()} />);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Crear postal', accessibilityRole: 'button' }).length).toBeGreaterThan(0);
  });

  it('Field muestra el error en lugar de la ayuda', () => {
    const tree = render(<Field label="Correo" hint="El de tu uni" error="Falta el correo" />);
    expect(text(tree)).toContain('Falta el correo');
    expect(text(tree)).not.toContain('"El de tu uni"');
  });

  it('RouteLine usa códigos y dice los nombres completos al lector de pantalla', () => {
    const tree = render(<RouteLine from="Sonora" to="Mexicali" toLabel="CETYS Mexicali" />);
    expect(text(tree)).toContain('SON');
    expect(text(tree)).toContain('MXL');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'De Sonora a CETYS Mexicali' }).length).toBeGreaterThan(0);
  });

  it('RouteLine escribe completo un lugar sin código', () => {
    expect(text(render(<RouteLine from="San Felipe" to="Mexicali" />))).toContain('San Felipe');
  });

  it('Postcard sin texto no deja un renglón vacío', () => {
    const props = { image: 'https://example.com/a.jpg', author: { name: 'Paula G.' }, stamp: { title: 'CETYS' } };
    expect(text(render(<Postcard {...props} text="Hola" />))).toContain('Hola');
    expect(text(render(<Postcard {...props} text="" />))).not.toContain('"children":[""]');
  });

  it('EmptyState ofrece la acción cuando la hay', () => {
    const onPress = jest.fn();
    const tree = render(<EmptyState message="Aún no hay postales" action={{ label: 'Mandar la primera', onPress }} />);
    act(() => tree.root.findByType(Button).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
