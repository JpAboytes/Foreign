import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
const mockReports = jest.fn<() => any>();
jest.mock('../../hooks/useReportsQueue', () => ({ useReportsQueue: () => mockReports() }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'admin' } }) }));
jest.mock('../roomies/ReportedListingActions', () => ({ __esModule: true, default: () => null }));
const mockRemove = jest.fn<(...args: unknown[]) => Promise<void>>();
jest.mock('../../services/adminService', () => ({ deleteAdminItem: (...args: unknown[]) => mockRemove(...args) }));
jest.mock('../../services/commentService', () => ({ deleteComment: (...args: unknown[]) => mockRemove('comments', args[1]) }));
jest.mock('../../services/moderationService', () => ({ deleteForumAnswer: (id: string) => mockRemove('answers', id) }));
jest.mock('../../services/planService', () => ({}));
jest.mock('../../services/raiteTripService', () => ({}));

import Reports from '../../app/(drawer)/(adminTabs)/reports';
import Photo from '../ui/Photo';

let tree: TestRenderer.ReactTestRenderer;
let alert: any;
const resolve = jest.fn<(...args: unknown[]) => Promise<void>>();
const refreshSilently = jest.fn();
const find = (testID: string) => tree.root.findAll((node) => node.props.testID === testID)[0];
const show = (report: object) => {
  mockReports.mockReturnValue({
    reports: [{ id: 'r1', targetId: 't1', reason: 'Otro', createdAt: '2026-12-25T00:00:00Z', targetSummary: 'algo', ...report }],
    loading: false, refreshing: false, error: null, reload: jest.fn(), refresh: jest.fn(), refreshSilently, resolve,
  });
  act(() => { tree = TestRenderer.create(<Reports />); });
};

beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => {});
  mockRemove.mockReset().mockResolvedValue(undefined);
  resolve.mockReset().mockResolvedValue(undefined);
  refreshSilently.mockReset();
});
afterEach(() => {
  act(() => tree.unmount());
});

describe('cola de reportes', () => {
  it.each([
    ['post', 'posts', '¿Borrar esta publicación?'],
    ['comment', 'comments', '¿Borrar este comentario?'],
    ['forum_question', 'forums', '¿Borrar esta pregunta?'],
    ['forum_answer', 'answers', '¿Borrar esta respuesta?'],
    ['map_location', 'locations', '¿Borrar este lugar?'],
  ])('%s: se borra tras confirmar y el reporte queda revisado', async (targetType, where, question) => {
    show({ targetType });
    await act(async () => find(`report-delete-${targetType}-r1`)!.props.onPress());
    expect(alert).toHaveBeenCalledWith(question, expect.any(String), expect.anything());
    expect(mockRemove).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0][2][1].onPress());
    expect(mockRemove).toHaveBeenCalledWith(where, 't1');
    expect(resolve).toHaveBeenCalledWith('r1', 'admin', 'reviewed');
    // Otros reportes del mismo contenido se actualizan.
    expect(refreshSilently).toHaveBeenCalledTimes(1);
  });

  it('si no se pudo borrar, el reporte sigue abierto', async () => {
    mockRemove.mockRejectedValue(new Error('sin red'));
    show({ targetType: 'comment' });
    await act(async () => find('report-delete-comment-r1')!.props.onPress());
    await act(async () => alert.mock.calls[0][2][1].onPress());
    expect(resolve).not.toHaveBeenCalled();
    expect(refreshSilently).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('Error', 'No se pudo borrar este comentario. Inténtalo de nuevo.');
  });

  it('enseña todas las fotos de lo reportado', () => {
    show({ targetType: 'map_location', targetPhotos: [{ path: 'a', url: 'a' }, { path: 'b', url: 'b' }] });
    expect(tree.root.findAllByType(Photo)).toHaveLength(2);
  });

  it('lo que no se pudo mostrar no se ofrece borrar', () => {
    show({ targetType: 'comment', targetSummary: undefined });
    expect(tree.root.findAllByProps({ children: 'No pudimos mostrarlo. Puede que ya no exista.' }).length).toBeGreaterThan(0);
    expect(find('report-delete-comment-r1')).toBeUndefined();
  });

  it.each([
    [undefined, 'No pudimos cargar lo que se reportó.'],
    ['Fiesta, en Mi casa', 'No pudimos cargar su foto.'],
  ])('si falló la carga no dice que ya no existe (texto: %s)', (targetSummary, message) => {
    show({ targetType: 'plan', targetSummary, targetLoadFailed: true });
    expect([find('report-load-failed-r1')!.props.children].flat().join('')).toContain(message);
    expect(tree.root.findAllByProps({ children: 'Plan no disponible' })).toHaveLength(0);
    expect(!!find('report-delete-plan-r1')).toBe(!!targetSummary);
  });
});
