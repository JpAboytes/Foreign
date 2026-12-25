import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

const mockReport: any = jest.fn();
jest.mock('../../services/moderationService', () => ({
  REPORT_REASONS: ['Spam', 'Acoso', 'Sexual', 'Falsa', 'Otro'],
  reportContent: (...a: any[]) => mockReport(...a),
  blockUser: jest.fn(),
}));

import { useModeration } from '../useModeration';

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

describe('menú para reportar', () => {
  it('muestra todos los motivos juntos, se puede cancelar y manda el elegido', async () => {
    open();
    expect(buttons().map((b) => b.text)).toEqual(['Spam', 'Acoso', 'Sexual', 'Falsa', 'Otro', 'Cancelar']);
    await act(async () => { await buttons().find((b) => b.text === 'Otro').onPress(); });
    expect(mockReport).toHaveBeenCalledWith('me', 'map_location', 'p1', 'Otro');
  });
});
