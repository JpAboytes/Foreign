import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { RefreshControl } from 'react-native';
import { Alert } from '../../utils/alerts';

const mockOverview: any = jest.fn();
const mockSend: any = jest.fn();
const mockAccept: any = jest.fn();
const mockReject: any = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('../../components/ui/CardListSkeleton', () => () => null);
jest.mock('../../services/auth', () => ({ getCurrentUser: async () => ({ id: 'yo' }) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({
  FriendRequestGoneError: class extends Error {},
  getFriendSearchOverview: (...a: any[]) => mockOverview(...a),
  sendFriendRequest: (...a: any[]) => mockSend(...a),
  acceptFriendRequest: (...a: any[]) => mockAccept(...a),
  rejectFriendRequest: (...a: any[]) => mockReject(...a),
}));

import FriendRequestScreen from '../../app/extra/friendRequest';
import { FriendRequestGoneError } from '../../services/profileService';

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
    mockAccept.mockReset().mockResolvedValue(undefined);
    mockReject.mockReset().mockResolvedValue(undefined);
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

  const mount = async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<FriendRequestScreen />);
    });
    const byLabel = (label: string) =>
      tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress);
    const shows = (text: string) => tree.root.findAll((n) => n.props.children === text).length > 0;
    return { tree, byLabel, shows };
  };

  it.each([
    ['Agregar', [], 'Solicitud enviada'],
    ['Aceptar', ['ana'], 'Amigos'],
    ['Rechazar', ['ana'], null],
  ])('«%s» cambia a la persona aunque la lista ya no se pueda actualizar', async (action, pendingRequests, label) => {
    mockOverview.mockResolvedValueOnce({ ...overview([]), pendingRequests }).mockRejectedValue(new Error('sin red'));
    const { tree, byLabel, shows } = await mount();
    await act(async () => {
      await byLabel(`${action} a Ana`)[0].props.onPress();
    });
    expect(byLabel(`${action} a Ana`)).toHaveLength(0);
    if (label) expect(shows(label)).toBe(true);
    else expect(byLabel('Agregar a Ana').length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('si retiraron la solicitud lo dice y deja de ofrecer «Aceptar»; sin red la deja para reintentar', async () => {
    mockOverview.mockResolvedValueOnce({ ...overview([]), pendingRequests: ['ana'] }).mockRejectedValue(new Error('sin red'));
    const { tree, byLabel } = await mount();
    mockAccept.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => {
      await byLabel('Aceptar a Ana')[0].props.onPress();
    });
    expect(Alert.alert).toHaveBeenLastCalledWith('Error', 'No se pudo aceptar la solicitud.');
    mockAccept.mockRejectedValueOnce(new FriendRequestGoneError());
    await act(async () => {
      await byLabel('Aceptar a Ana')[0].props.onPress();
    });
    expect(Alert.alert).toHaveBeenLastCalledWith('Solicitud no disponible', 'Ya no hay una solicitud de esta persona.');
    expect(byLabel('Aceptar a Ana')).toHaveLength(0);
    expect(byLabel('Agregar a Ana').length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('una lista pedida antes no regresa «Agregar» a quien ya le mandaste solicitud', async () => {
    const users = [{ id: 'ana', name: 'Ana' }, { id: 'beto', name: 'Beto' }];
    let answerOld!: (value: unknown) => void;
    mockOverview
      .mockResolvedValueOnce({ ...overview([]), users })
      .mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)))
      .mockResolvedValueOnce({ ...overview(['ana', 'beto']), users });
    const { tree, byLabel } = await mount();
    await act(async () => {
      byLabel('Agregar a Ana')[0].props.onPress();
    });
    await act(async () => {
      await byLabel('Agregar a Beto')[0].props.onPress();
    });
    await act(async () => answerOld({ ...overview(['ana']), users }));
    expect(byLabel('Agregar a Ana')).toHaveLength(0);
    expect(byLabel('Agregar a Beto')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('si al jalar no se pudo actualizar, lo dice y deja la lista', async () => {
    mockOverview.mockResolvedValueOnce(overview([])).mockRejectedValue(new Error('sin red'));
    const { tree, byLabel } = await mount();
    jest.useFakeTimers();
    await act(async () => {
      await tree.root.findByType(RefreshControl).props.onRefresh();
    });
    act(() => {
      jest.runAllTimers();
    });
    jest.useRealTimers();
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'No pudimos actualizar la lista. Intenta de nuevo.');
    expect(byLabel('Agregar a Ana').length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });
});
