import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Keyboard } from 'react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import PillTabBar from '../PillTabBar';

const routes = [
  { key: 'feed-1', name: 'feed' },
  { key: 'map-1', name: 'map' },
  { key: 'forum-1', name: 'forum' },
];
const emit = jest.fn((_event: unknown) => ({ defaultPrevented: false }));
const navigateToTab = jest.fn();

const renderBar = (options: Record<string, object> = {}) => {
  const titles: Record<string, string> = { feed: 'Inicio', map: 'Mapa', forum: 'Foro' };
  const descriptors = Object.fromEntries(
    routes.map(({ key, name }) => [key, { options: { title: titles[name], tabBarButtonTestID: `tab-${name}`, ...options[name] } }]),
  );
  const props = { state: { index: 0, routes }, descriptors, emitter: { emit }, navigateToTab } as any;
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<PillTabBar {...props} />);
  });
  return tree;
};
const tab = (tree: TestRenderer.ReactTestRenderer, name: string) => tree.root.findAllByProps({ testID: `tab-${name}` })[0];

describe('PillTabBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marca la sección activa y navega a otra al tocarla', () => {
    const tree = renderBar();
    expect(tab(tree, 'feed').props.accessibilityState).toEqual({ selected: true });
    act(() => tab(tree, 'map').props.onPress());
    expect(navigateToTab).toHaveBeenCalledWith('map-1');
  });

  it('avisa del toque en la sección activa, pero no navega', () => {
    const tree = renderBar();
    act(() => tab(tree, 'feed').props.onPress());
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabPress', target: 'feed-1' }));
    expect(navigateToTab).not.toHaveBeenCalled();
  });

  it('no muestra las secciones ocultas para invitados', () => {
    const tree = renderBar({ forum: { tabBarItemStyle: { display: 'none' } } });
    expect(tree.root.findAllByProps({ testID: 'tab-forum' })).toHaveLength(0);
  });

  it('dice en la etiqueta que hay algo nuevo', () => {
    const tree = renderBar({ map: { tabBarBadge: '!' } });
    expect(tab(tree, 'map').props.accessibilityLabel).toBe('Mapa, tienes algo nuevo');
  });

  it('se esconde con el teclado abierto', () => {
    const listeners: Record<string, () => void> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, callback: () => void) => {
      listeners[event] = callback;
      return { remove: jest.fn() };
    }) as any);
    const tree = renderBar();
    act(() => (listeners.keyboardWillShow ?? listeners.keyboardDidShow)());
    expect(tree.toJSON()).toBeNull();
    act(() => (listeners.keyboardWillHide ?? listeners.keyboardDidHide)());
    expect(tree.toJSON()).not.toBeNull();
    spy.mockRestore();
  });
});
