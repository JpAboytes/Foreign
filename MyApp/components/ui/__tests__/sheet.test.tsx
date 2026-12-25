import React from 'react';
import { Modal, Platform } from 'react-native';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import Sheet from '../Sheet';

const realOS = Platform.OS;
let tree: TestRenderer.ReactTestRenderer;

const Two = ({ open }: { open: 'primera' | 'segunda' | null }) => (
  <>
    <Sheet visible={open === 'primera'} title="Primera" onClose={() => {}}>{null}</Sheet>
    <Sheet visible={open === 'segunda'} title="Segunda" onClose={() => {}}>{null}</Sheet>
  </>
);
const show = (open: 'primera' | 'segunda' | null) => act(() => tree.update(<Two open={open} />));
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const visible = () => tree.root.findAllByType(Modal).map((modal) => modal.props.visible);

beforeEach(() => {
  jest.useFakeTimers();
  act(() => { tree = TestRenderer.create(<Two open={null} />); });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
  Platform.OS = realOS;
});

it('en iPhone la segunda hoja espera a que baje la primera', () => {
  Platform.OS = 'ios';
  show('primera');
  wait(1000);
  expect(visible()).toEqual([true, false]);

  show('segunda');
  wait(300);
  expect(visible()).toEqual([false, false]);
  wait(400);
  expect(visible()).toEqual([false, true]);
});

it('en Android se abre de inmediato', () => {
  Platform.OS = 'android';
  show('primera');
  show('segunda');
  expect(visible()).toEqual([false, true]);
});
