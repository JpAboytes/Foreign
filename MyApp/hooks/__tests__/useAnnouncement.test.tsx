import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { useAnnouncement } from '../useAnnouncement';

const realOS = Platform.OS;
const announce: any = jest.fn();

const Harness = ({ message, onMount }: { message?: string; onMount?: boolean }) => {
  useAnnouncement(message, { onMount });
  return null;
};
const render = (...elements: React.ReactElement[]) => {
  let tree: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(elements[0]); });
  elements.slice(1).forEach((element) => act(() => tree.update(element)));
};
const said = () => announce.mock.calls.map(([message]: [string]) => message);

beforeEach(() => {
  Platform.OS = 'ios';
  announce.mockReset();
  AccessibilityInfo.announceForAccessibilityWithOptions = announce;
});
afterEach(() => { Platform.OS = realOS; });

it('dice el mensaje cuando aparece o cambia, y no al repetirse ni al borrarse', () => {
  render(<Harness />, <Harness message="Falta la ciudad" />, <Harness message="Falta la ciudad" />, <Harness />, <Harness message="Esa hora ya pasó" />);
  expect(said()).toEqual(['Falta la ciudad', 'Esa hora ya pasó']);
});

it('lo que ya estaba al abrir la pantalla solo se dice si se pide', () => {
  render(<Harness message="3 lugares" />);
  expect(said()).toEqual([]);
  render(<Harness message="Tienes lugar" onMount />);
  expect(said()).toEqual(['Tienes lugar']);
});

it('en Android lo dice accessibilityLiveRegion, no esto', () => {
  Platform.OS = 'android';
  render(<Harness />, <Harness message="Falta la ciudad" />);
  expect(said()).toEqual([]);
});
