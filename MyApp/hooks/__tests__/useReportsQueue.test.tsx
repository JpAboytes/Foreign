import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockList: any = jest.fn();
const mockResolve: any = jest.fn();
jest.mock('../../services/moderationService', () => ({
  listOpenReports: (...a: any[]) => mockList(...a),
  resolveReport: (...a: any[]) => mockResolve(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useReportsQueue } from '../useReportsQueue';

function mount() {
  const ref: { current: ReturnType<typeof useReportsQueue> | null } = { current: null };
  function Harness() {
    ref.current = useReportsQueue();
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

const reports = [{ id: 'r1' }, { id: 'r2' }];

describe('useReportsQueue', () => {
  beforeEach(() => {
    mockList.mockReset();
    mockResolve.mockReset();
  });

  it('pasa de loading a datos', async () => {
    mockList.mockResolvedValue(reports);
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.reports).toHaveLength(2);
  });

  it('expone el error en es-MX y reload se recupera', async () => {
    mockList.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar los reportes.');

    mockList.mockResolvedValue(reports);
    await act(async () => {
      await ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.reports).toHaveLength(2);
  });

  it('resolve quita el reporte de la cola', async () => {
    mockList.mockResolvedValue(reports);
    mockResolve.mockResolvedValue(undefined);
    const { ref, done } = mount();
    await done;
    await act(async () => {
      await ref.current!.resolve('r1', 'admin', 'reviewed');
    });
    expect(mockResolve).toHaveBeenCalledWith('r1', 'admin', 'reviewed');
    expect(ref.current!.reports.map((r: any) => r.id)).toEqual(['r2']);
  });

  it('si resolve falla conserva el reporte y propaga el error', async () => {
    mockList.mockResolvedValue(reports);
    mockResolve.mockRejectedValue(new Error('boom'));
    const { ref, done } = mount();
    await done;
    await act(async () => {
      await expect(ref.current!.resolve('r1', 'admin', 'dismissed')).rejects.toThrow('boom');
    });
    expect(ref.current!.reports).toHaveLength(2);
  });
});
