import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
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

describe('pedir raite', () => {
  it('manda la solicitud a los elegidos y la siguiente empieza sin nadie elegido', async () => {
    jest.useFakeTimers();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
    await act(async () => ref.current!.sendRaiteRequest());

    expect(mockSend).toHaveBeenCalledWith('yo', here, there, ['a']);
    expect(ref.current!.isRaiteActive).toBe(false);
    expect(ref.current!.selectedFriends).toEqual([]);
    jest.useRealTimers();
  });
});
