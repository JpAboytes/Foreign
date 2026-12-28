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

// El último efecto de foco, para simular que se vuelve a la pantalla.
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
    require('react').useEffect(effect, [effect]);
  },
}));

import { Alert } from '../../utils/alerts';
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

  it('al volver a la pantalla trae los reportes nuevos sin quitar la lista', async () => {
    mockList.mockResolvedValue(reports);
    const { ref, done } = mount();
    await done;
    mockList.mockResolvedValue([...reports, { id: 'r3' }]);
    act(() => mockFocus());
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.reports).toHaveLength(2);
    await act(async () => {});
    expect(ref.current!.reports.map((r: any) => r.id)).toEqual(['r1', 'r2', 'r3']);
  });

  it('si no se pudo actualizar conserva la lista, y solo avisa si se pidió', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockList.mockResolvedValue(reports);
    const { ref, done } = mount();
    await done;
    mockList.mockRejectedValue(new Error('sin red'));
    await act(async () => mockFocus());
    expect(alert).not.toHaveBeenCalled();
    await act(async () => {
      await ref.current!.refresh();
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(ref.current!.refreshing).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.reports).toHaveLength(2);
    alert.mockRestore();
  });

  it('una lectura que empezó antes de cerrar un reporte no lo regresa a la cola', async () => {
    mockList.mockResolvedValue(reports);
    mockResolve.mockResolvedValue(undefined);
    const { ref, done } = mount();
    await done;
    let answer: (list: unknown) => void = () => {};
    mockList.mockReturnValue(new Promise((r) => (answer = r)));
    act(() => mockFocus());
    await act(async () => {
      await ref.current!.resolve('r1', 'admin', 'reviewed');
    });
    await act(async () => answer(reports));
    expect(ref.current!.reports.map((r: any) => r.id)).toEqual(['r2']);
  });
});
