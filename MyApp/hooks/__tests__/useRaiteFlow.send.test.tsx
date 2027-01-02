import React from 'react';
import { afterEach, describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockSend: any = jest.fn(async () => undefined);
const mockWasSent: any = jest.fn(async () => false);
const mockParams = {};
const mockRaite = { setHasActiveRaiteRequest: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('../../context/RaiteContext', () => ({ useRaite: () => mockRaite }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/raiteService', () => ({
  sendRaiteRequest: (...a: any[]) => mockSend(...a),
  subscribeToRaitesForMe: () => () => {},
  wasRaiteRequestSent: (...a: any[]) => mockWasSent(...a),
}));

import { useRaiteFlow } from '../useRaiteFlow';

const here = { latitude: 1, longitude: 1 };
const there = { latitude: 2, longitude: 2 };

const openFriends = () => {
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => {});
  mockSend.mockReset().mockResolvedValue(undefined);
  mockWasSent.mockReset().mockResolvedValue(false);
  const ref: { current: ReturnType<typeof useRaiteFlow> | null } = { current: null };
  const Harness = () => {
    ref.current = useRaiteFlow('yo', here);
    return null;
  };
  act(() => {
    TestRenderer.create(<Harness />);
  });
  act(() => ref.current!.toggleRaiteMode());
  act(() => ref.current!.handleMapPress({ nativeEvent: { coordinate: there } }));
  expect(ref.current!.raiteConfirmModalVisible).toBe(true);
  act(() => ref.current!.confirmRaiteRequest());
  act(() => ref.current!.toggleFriendSelection('a'));
  return ref as { current: ReturnType<typeof useRaiteFlow> };
};

afterEach(() => {
  jest.useRealTimers();
});

describe('pedir raite', () => {
  it('si no se pudo enviar, el destino y los amigos siguen elegidos para reintentar', async () => {
    const ref = openFriends();
    mockSend.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => ref.current.sendRaiteRequest());
    expect(Alert.alert).toHaveBeenCalledWith('No se pudo enviar', expect.any(String));
    expect(ref.current).toMatchObject({
      isRaiteActive: true, friendSelectionModalVisible: true, selectedRaitePlace: there, selectedFriends: ['a'], busy: false,
    });

    await act(async () => ref.current.sendRaiteRequest());
    expect(mockSend).toHaveBeenLastCalledWith('yo', here, there, ['a']);
    expect(ref.current).toMatchObject({ isRaiteActive: false, friendSelectionModalVisible: false });
  });

  it('si la solicitud sí había llegado, reintentar no la manda otra vez', async () => {
    const ref = openFriends();
    mockSend.mockRejectedValueOnce(new Error('sin respuesta'));
    await act(async () => ref.current.sendRaiteRequest());
    expect(mockWasSent).not.toHaveBeenCalled();

    mockWasSent.mockResolvedValue(true);
    await act(async () => ref.current.sendRaiteRequest());
    expect(mockWasSent).toHaveBeenCalledWith('yo', there, ['a']);
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenLastCalledWith('Solicitud enviada');
    expect(ref.current).toMatchObject({ isRaiteActive: false, friendSelectionModalVisible: false });
  });

  it('si no se pudo comprobar, no la manda y el siguiente intento vuelve a comprobar', async () => {
    const ref = openFriends();
    mockSend.mockRejectedValueOnce(new Error('sin respuesta'));
    await act(async () => ref.current.sendRaiteRequest());
    mockWasSent.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => ref.current.sendRaiteRequest());
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenLastCalledWith('No se pudo enviar', expect.any(String));

    await act(async () => ref.current.sendRaiteRequest());
    expect(mockWasSent).toHaveBeenCalledTimes(2);
    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  it('con otros amigos es otra solicitud: se manda sin buscar la anterior', async () => {
    const ref = openFriends();
    mockSend.mockRejectedValueOnce(new Error('sin respuesta'));
    await act(async () => ref.current.sendRaiteRequest());
    act(() => ref.current.toggleFriendSelection('b'));
    await act(async () => ref.current.sendRaiteRequest());
    expect(mockWasSent).not.toHaveBeenCalled();
    expect(mockSend).toHaveBeenLastCalledWith('yo', here, there, ['a', 'b']);
  });

  it('un doble toque manda una sola solicitud', async () => {
    const ref = openFriends();
    let finish = () => {};
    mockSend.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    await act(async () => {
      void ref.current.sendRaiteRequest();
      void ref.current.sendRaiteRequest();
    });
    expect(ref.current.busy).toBe(true);
    await act(async () => finish());
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(ref.current.busy).toBe(false);
  });

  it('manda la solicitud a los elegidos y la siguiente empieza sin nadie elegido', async () => {
    const ref = openFriends();
    await act(async () => ref.current.sendRaiteRequest());

    expect(mockSend).toHaveBeenCalledWith('yo', here, there, ['a']);
    expect(ref.current.isRaiteActive).toBe(false);
    expect(ref.current.selectedFriends).toEqual([]);
  });
});
