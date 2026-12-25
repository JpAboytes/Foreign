import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
// La animación de las siluetas necesita el módulo nativo.
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/moderationService', () => ({ excludeBlocked: (items: unknown[]) => items }));
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: [], ready: true }) }));

let mockUniversity: string | undefined;
jest.mock('../../context/UserContext', () => ({
  useUser: () => ({ user: { id: 'yo' }, userProfile: { uid: 'yo', university: mockUniversity } }),
}));

const mockGetAll = jest.fn<() => Promise<unknown[]>>();
const mockGetByUniversity = jest.fn<(university: string) => Promise<unknown[]>>();
jest.mock('../../services/mentorService', () => ({
  getMentors: () => mockGetAll(),
  getMentorsByUniversity: (university: string) => mockGetByUniversity(university),
}));

import MentorListScreen from '../../app/extra/mentorList';
import CardListSkeleton from '../ui/CardListSkeleton';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import FilterPill from '../ui/FilterPill';
import MentorCard from '../mentor/MentorCard';
import SearchField from '../ui/SearchField';

const ana = { uid: 'm1', name: 'Ana', email: null };
let tree: TestRenderer.ReactTestRenderer;

const render = async () => {
  await act(async () => {
    tree = TestRenderer.create(<MentorListScreen />);
  });
};
const pillLabels = () => tree.root.findAllByType(FilterPill).map((pill) => pill.props.label);
const tapPill = (label: string) =>
  act(async () => {
    tree.root.findAllByType(FilterPill).find((pill) => pill.props.label === label)!.props.onPress();
  });

beforeEach(() => {
  mockUniversity = 'CETYS';
  mockGetAll.mockReset().mockResolvedValue([ana]);
  mockGetByUniversity.mockReset().mockResolvedValue([ana]);
});

// Desmontar cancela los temporizadores de FlatList.
afterEach(() => {
  act(() => tree.unmount());
});

describe('mentorList: filtros siempre a la mano', () => {
  it('si falla un filtro se puede cambiar al otro', async () => {
    mockGetByUniversity.mockRejectedValue(new Error('sin red'));
    await render();
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(1);

    await tapPill('Todos');
    expect(tree.root.findAllByType(ErrorState)).toHaveLength(0);
    expect(tree.root.findAllByType(MentorCard)).toHaveLength(1);
  });

  it('el buscador sigue en pantalla mientras carga', async () => {
    mockGetByUniversity.mockReturnValue(new Promise(() => {}));
    await render();
    expect(tree.root.findAllByType(CardListSkeleton)).toHaveLength(1);
    expect(tree.root.findAllByType(SearchField)).toHaveLength(1);
  });

  it('sin universidad en el perfil no ofrece «Mi universidad»', async () => {
    mockUniversity = undefined;
    await render();
    expect(pillLabels()).toEqual(['Todos']);
    expect(mockGetAll).toHaveBeenCalledTimes(1);
  });
});

describe('mentorList: por qué está vacía', () => {
  const emptyMessage = () => tree.root.findByType(EmptyState).props.message;

  it('distingue universidad sin mentores, ningún mentor y búsqueda sin resultados', async () => {
    mockGetByUniversity.mockResolvedValue([]);
    mockGetAll.mockResolvedValue([]);
    await render();
    expect(emptyMessage()).toContain('de tu universidad');

    await tapPill('Todos');
    expect(emptyMessage()).toBe('No hay mentores disponibles por ahora.');

    await act(async () => tree.root.findByType(SearchField).props.onChangeText('zzz'));
    expect(emptyMessage()).toBe('Ningún mentor coincide con tu búsqueda.');
  });
});
