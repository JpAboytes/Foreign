import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  const Stack = () => null;
  Stack.Screen = () => null;
  return {
    Stack,
    Link: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
  };
});

import NotFoundScreen from '../../app/+not-found';

describe('NotFoundScreen', () => {
  it('muestra los textos en español', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<NotFoundScreen />);
    });
    const texts = JSON.stringify(tree.toJSON());
    expect(texts).toContain('Esta pantalla no existe.');
    expect(texts).toContain('Volver al inicio');
    expect(texts).not.toContain("doesn't exist");
  });
});
