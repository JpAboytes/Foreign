import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

import FriendSearchRow from '../friends/FriendSearchRow';

const actions = { onAdd: jest.fn(), onAccept: jest.fn(), onReject: jest.fn() };

const buttons = (status: 'none' | 'pending' | 'sent' | 'friend') => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<FriendSearchRow name="Ana" status={status} busy={false} {...actions} />);
  });
  const found = tree.root.findAll((node) => node.props.accessibilityRole === 'button' && !!node.props.onPress);
  return new Map(found.map(({ props }) => [props.accessibilityLabel as string, props.onPress as () => void]));
};

describe('FriendSearchRow', () => {
  it('ofrece agregar a quien no es amigo', () => {
    const found = buttons('none');
    expect([...found.keys()]).toEqual(['Agregar a Ana']);
    act(() => found.get('Agregar a Ana')!());
    expect(actions.onAdd).toHaveBeenCalled();
  });

  it('responde una solicitud pendiente', () => {
    const found = buttons('pending');
    act(() => found.get('Aceptar a Ana')!());
    act(() => found.get('Rechazar a Ana')!());
    expect(actions.onAccept).toHaveBeenCalledTimes(1);
    expect(actions.onReject).toHaveBeenCalledTimes(1);
  });

  it('no deja mandar otra vez una solicitud enviada', () => {
    expect(buttons('sent').size).toBe(0);
  });

  it('no ofrece nada a quien ya es amigo', () => {
    expect(buttons('friend').size).toBe(0);
  });
});
