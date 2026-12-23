import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { Alert, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockReport: any = jest.fn();
jest.mock('../../services/moderationService', () => ({
  REPORT_REASONS: ['Spam', 'Acoso', 'Sexual', 'Falsa', 'Otro'],
  reportContent: (...a: any[]) => mockReport(...a),
  blockUser: jest.fn(),
}));

import { useModeration } from '../useModeration';

const originalOS = Platform.OS;
let alert: any;
const open = () => {
  let hook!: ReturnType<typeof useModeration>;
  const Harness = () => { hook = useModeration('me'); return null; };
  act(() => { TestRenderer.create(<Harness />); });
  hook.openReportMenu('map_location', 'p1', 'Reportar lugar');
};
const buttons = (): any[] => alert.mock.calls[alert.mock.calls.length - 1][2];

beforeEach(() => {
  mockReport.mockReset().mockResolvedValue(undefined);
  alert = jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => {});
});
afterEach(() => { Platform.OS = originalOS; });

describe('menú para reportar', () => {
  it('en Android todos los motivos se alcanzan de 3 en 3 y siempre se puede cancelar', async () => {
    Platform.OS = 'android';
    open();
    const seen: string[] = [];
    for (;;) {
      expect(buttons().length).toBeLessThanOrEqual(3);
      expect(alert.mock.calls[alert.mock.calls.length - 1][3]).toEqual({ cancelable: true });
      seen.push(...buttons().map((b) => b.text));
      const more = buttons().find((b) => b.text === 'Más motivos');
      if (!more) break;
      more.onPress();
    }
    expect(seen).toEqual(expect.arrayContaining(['Spam', 'Acoso', 'Sexual', 'Falsa', 'Otro', 'Cancelar']));
    await act(async () => { await buttons().find((b) => b.text === 'Otro').onPress(); });
    expect(mockReport).toHaveBeenCalledWith('me', 'map_location', 'p1', 'Otro');
  });

  it('en iOS salen todos juntos', () => {
    Platform.OS = 'ios';
    open();
    expect(buttons()).toHaveLength(6);
  });
});
