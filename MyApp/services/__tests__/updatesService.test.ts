import { describe, it, expect, beforeEach, jest } from '@jest/globals';

const mockCapture = jest.fn();
const mockCheck = jest.fn<(...a: any[]) => Promise<any>>();
const mockFetch = jest.fn<(...a: any[]) => Promise<any>>();
const mockReload = jest.fn<(...a: any[]) => Promise<any>>();
const mockUpdates: { isEnabled: boolean } = { isEnabled: true };

jest.mock('../monitoring', () => ({ captureError: (...a: any[]) => mockCapture(...a) }));
jest.mock('expo-updates', () => ({
  get isEnabled() {
    return mockUpdates.isEnabled;
  },
  checkForUpdateAsync: (...a: any[]) => mockCheck(...a),
  fetchUpdateAsync: (...a: any[]) => mockFetch(...a),
  reloadAsync: (...a: any[]) => mockReload(...a),
}));

import {
  checkForUpdateAndReload,
  isCriticalManifest,
  __resetUpdatesStateForTests,
  UPDATE_CHECK_THROTTLE_MS,
} from '../updatesService';

describe('updatesService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    __resetUpdatesStateForTests();
    (globalThis as any).__DEV__ = false;
    mockUpdates.isEnabled = true;
    mockCheck.mockResolvedValue({ isAvailable: false });
    mockFetch.mockResolvedValue({ isNew: true, manifest: { extra: {} } });
    mockReload.mockResolvedValue(undefined);
  });

  it('es no-op en __DEV__', async () => {
    (globalThis as any).__DEV__ = true;
    await checkForUpdateAndReload();
    expect(mockCheck).not.toHaveBeenCalled();
  });

  it('es no-op si expo-updates está deshabilitado', async () => {
    mockUpdates.isEnabled = false;
    await checkForUpdateAndReload();
    expect(mockCheck).not.toHaveBeenCalled();
  });

  it('sin update no descarga ni recarga', async () => {
    await checkForUpdateAndReload();
    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('con update descarga y no recarga', async () => {
    mockCheck.mockResolvedValue({ isAvailable: true, manifest: {} });
    await checkForUpdateAndReload();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('con update crítico recarga', async () => {
    mockCheck.mockResolvedValue({ isAvailable: true, manifest: {} });
    mockFetch.mockResolvedValue({ isNew: true, manifest: { extra: { expoClient: { extra: { critical: true } } } } });
    await checkForUpdateAndReload();
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('isCriticalManifest solo acepta true estricto', () => {
    expect(isCriticalManifest({ extra: { critical: true } })).toBe(true);
    expect(isCriticalManifest({ extra: { critical: 'true' } })).toBe(false);
    expect(isCriticalManifest(undefined)).toBe(false);
  });

  it('los errores no lanzan y se reportan', async () => {
    const err = new Error('red');
    mockCheck.mockRejectedValue(err);
    await expect(checkForUpdateAndReload()).resolves.toBeUndefined();
    expect(mockCapture).toHaveBeenCalledWith(err, expect.any(Object));
  });

  it('aplica throttle de 15 min', async () => {
    const t0 = 1_000_000;
    const spy = jest.spyOn(Date, 'now').mockReturnValue(t0);
    await checkForUpdateAndReload();
    spy.mockReturnValue(t0 + UPDATE_CHECK_THROTTLE_MS - 1);
    await checkForUpdateAndReload();
    expect(mockCheck).toHaveBeenCalledTimes(1);
    spy.mockReturnValue(t0 + UPDATE_CHECK_THROTTLE_MS);
    await checkForUpdateAndReload();
    expect(mockCheck).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});
