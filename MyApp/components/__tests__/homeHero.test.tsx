import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

// El mock que trae Reanimated no arranca sin su parte nativa.
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: any, ...args: any[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { FlatList, View } = jest.requireActual<any>('react-native');
  return {
    __esModule: true,
    default: { FlatList, View },
    useSharedValue: (value: any) => require('react').useRef({ value }).current,
    useAnimatedStyle: (style: any) => style(),
    useAnimatedScrollHandler: () => undefined,
    useAnimatedReaction: () => undefined,
    useReducedMotion: () => false,
  };
});
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 76 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

import HomeHero, { EmptyHero } from '../feed/HomeHero';

const post = (id: string, userId = 'ana'): any => ({
  id, userId, image: 'http://x/i.jpg', caption: `texto ${id}`, createdAt: '2026-12-23T18:00:00Z',
  user: { id: userId, name: 'Ana López', originState: 'Durango' },
});
const scrollY: any = { value: 0 };
const onOpen = jest.fn();

let tree: TestRenderer.ReactTestRenderer;
const hero = (posts: any[]) => (
  <HomeHero scrollY={scrollY} title="Hoy" posts={posts} currentUserId="yo" onOpen={onOpen} />
);
const mount = (element: React.ReactElement) => act(() => { tree = TestRenderer.create(element); });
const button = (label: string) =>
  tree.root.findAllByProps({ accessibilityLabel: label, accessibilityRole: 'button' })[0];
const place = () => tree.root.findAllByProps({ testID: 'home-hero-next' })[0]?.props.accessibilityValue.text;
const next = () => act(() => { tree.root.findAllByProps({ testID: 'home-hero-next' })[0].props.onPress(); });

beforeEach(() => { jest.clearAllMocks(); });
afterEach(() => { act(() => { tree.unmount(); }); });

describe('Portada de Inicio', () => {
  it('pasa a la siguiente con el botón y de la última regresa a la primera', () => {
    mount(hero([post('a'), post('b')]));
    expect(place()).toBe('1 de 2');
    next();
    expect(place()).toBe('2 de 2');
    expect(button('Volver a la primera postal')).toBeTruthy();
    next();
    expect(place()).toBe('1 de 2');
  });

  it('al llegar una postal más nueva empieza por ella, y no truena si quedan menos', () => {
    mount(hero([post('a'), post('b')]));
    next();
    act(() => tree.update(hero([post('c'), post('a'), post('b')])));
    expect(place()).toBe('1 de 3');
    next();
    act(() => tree.update(hero([post('c')])));
    expect(place()).toBeUndefined();
  });

  it('Contestar abre la postal para escribir; la tuya solo se ve', () => {
    mount(hero([post('a')]));
    act(() => { button('Contestar la postal de Ana López').props.onPress(); });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), true);
    act(() => tree.update(hero([post('m', 'yo')])));
    act(() => { button('Ver tu postal').props.onPress(); });
    expect(onOpen).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm' }), false);
  });

  it('sin postales invita a mandar la primera', () => {
    const onPress = jest.fn();
    mount(<EmptyHero scrollY={scrollY} onPress={onPress} />);
    act(() => { button('Mandar postal').props.onPress(); });
    expect(onPress).toHaveBeenCalled();
  });
});
