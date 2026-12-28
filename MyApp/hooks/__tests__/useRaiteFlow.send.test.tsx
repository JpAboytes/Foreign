import React from 'react';
import { afterEach, describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockSend: any = jest.fn(async () => undefined);
const mockParams = {};
const mockRaite = { setHasActiveRaiteRequest: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('../../context/RaiteContext', () => ({ useRaite: () => mockRaite }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/raiteService', () => ({
  sendRaiteRequest: (...a: any[]) => mockSend(...a),
  subscribeToRaitesForMe: () => () => {},
}));

import { useRaiteFlow } from '../useRaiteFlow';

const here = { latitude: 1, longitude: 1 };
const there = { latitude: 2, longitude: 2 };

const openFriends = () => {
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => {});
  mockSend.mockReset().mockResolvedValue(undefined);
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
