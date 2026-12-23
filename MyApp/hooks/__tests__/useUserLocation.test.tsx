import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { AppState, Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockRequest: any = jest.fn();
const mockGet: any = jest.fn();
const mockCurrent: any = jest.fn();
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => mockRequest(),
  getForegroundPermissionsAsync: () => mockGet(),
  getLastKnownPositionAsync: async () => null,
  getCurrentPositionAsync: () => mockCurrent(),
}));
jest.mock('../../services/monitoring', () => ({ logWarning: jest.fn() }));

import { useUserLocation } from '../useUserLocation';

const ref: { current: ReturnType<typeof useUserLocation> } = { current: null as any };
const Harness = () => { ref.current = useUserLocation(); return null; };
const mount = () => act(async () => { TestRenderer.create(<Harness />); });
const granted = { granted: true, canAskAgain: true };
let onAppState: (state: string) => Promise<void>;

beforeEach(() => {
  mockCurrent.mockReset().mockResolvedValue({ coords: { latitude: 1, longitude: 2 } });
  mockRequest.mockReset().mockResolvedValue(granted);
  mockGet.mockReset().mockResolvedValue(granted);
  jest.spyOn(Linking, 'openSettings').mockReset().mockResolvedValue();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_event: string, callback: any) => {
    onAppState = callback;
    return { remove: jest.fn() };
  }) as any);
});

describe('useUserLocation', () => {
  it('con permiso entrega la ubicación', async () => {
    await mount();
    expect(ref.current).toMatchObject({ status: 'ready', location: { latitude: 1, longitude: 2 } });
  });

  it('con el permiso negado deja de cargar', async () => {
    mockRequest.mockResolvedValue({ granted: false, canAskAgain: true });
    await mount();
    expect(ref.current).toMatchObject({ status: 'denied', location: null });
  });

  it('si el teléfono no da la ubicación, deja de cargar', async () => {
    mockCurrent.mockRejectedValue(new Error('gps'));
    await mount();
    expect(ref.current.status).toBe('unavailable');
  });

  it('decir que no otra vez no saca de la app', async () => {
    mockRequest.mockResolvedValue({ granted: false, canAskAgain: false });
    mockGet.mockResolvedValue({ granted: false, canAskAgain: true });
    await mount();
    await act(async () => { await ref.current.request(); });
    expect(Linking.openSettings).not.toHaveBeenCalled();
    expect(ref.current.status).toBe('denied');
  });

  it('«Activar» abre los ajustes si ya no se puede preguntar, y al volver con permiso se ubica', async () => {
    mockRequest.mockResolvedValue({ granted: false, canAskAgain: false });
    mockGet.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await mount();
    await act(async () => { await ref.current.request(); });
    expect(Linking.openSettings).toHaveBeenCalled();
    await act(async () => { await onAppState('active'); });
    expect(ref.current.status).toBe('ready');
  });
});
