import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockOverview: any = jest.fn();
const mockSend: any = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('../../components/ui/CardListSkeleton', () => () => null);
jest.mock('../../services/auth', () => ({ getCurrentUser: async () => ({ id: 'yo' }) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({
  getFriendSearchOverview: (...a: any[]) => mockOverview(...a),
  sendFriendRequest: (...a: any[]) => mockSend(...a),
  acceptFriendRequest: jest.fn(),
  rejectFriendRequest: jest.fn(),
}));

import FriendRequestScreen from '../../app/extra/friendRequest';

const overview = (sentRequests: string[]) => ({
  users: [{ id: 'ana', name: 'Ana' }],
  friends: [],
  pendingRequests: [],
  sentRequests,
});

describe('Solicitudes de amistad', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSend.mockReset().mockResolvedValue(undefined);
    mockOverview.mockReset();
  });

  it('al enviar una solicitud, «Agregar» cambia a «Solicitud enviada»', async () => {
    mockOverview.mockResolvedValueOnce(overview([])).mockResolvedValueOnce(overview(['ana']));
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<FriendRequestScreen />);
    });
    const add = () =>
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Agregar a Ana' && !!n.props.onPress);
    const sent = () => tree.root.findAll((n) => n.props.children === 'Solicitud enviada');
    expect(sent()).toHaveLength(0);

    await act(async () => {
      await add()[0].props.onPress();
    });
    expect(mockSend).toHaveBeenCalledWith('yo', 'ana');
    expect(add()).toHaveLength(0);
    expect(sent().length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('si la otra persona te agregó mientras veías la lista, avisa y ofrece «Aceptar»', async () => {
    mockOverview
      .mockResolvedValueOnce(overview([]))
      .mockResolvedValueOnce({ ...overview([]), pendingRequests: ['ana'] });
    mockSend.mockRejectedValue({ code: '23505' });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<FriendRequestScreen />);
    });
    const byLabel = (label: string) =>
      tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress);

    await act(async () => {
      await byLabel('Agregar a Ana')[0].props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith('Solicitud pendiente', 'Ya hay una solicitud entre ustedes.');
    expect(byLabel('Agregar a Ana')).toHaveLength(0);
    expect(byLabel('Aceptar a Ana').length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });
});
