import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { Text, TextInput } from 'react-native';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

// El proyecto no incluye los tipos de Node.
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

const mockPush: any = jest.fn();
const mockBack: any = jest.fn();
const mockReplace: any = jest.fn();
const mockMentors: any = jest.fn();
let mockFocus: () => void = () => {};
const mockCounts: any = jest.fn();
const mockAddMentor: any = jest.fn();
const mockCandidates: any = jest.fn();
jest.mock('expo-router', () => {
  const router = { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a), back: () => mockBack() };
  return {
    useRouter: () => router,
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      jest.requireActual<typeof React>('react').useEffect(effect, [effect]);
    },
  };
});
jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, MaterialIcons: icon, FontAwesome5: icon, MaterialCommunityIcons: icon, Feather: icon };
});
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/adminService', () => ({
  getAdminCounts: () => mockCounts(),
  listAdminItems: (...a: any[]) => mockMentors(...a),
  listMentorCandidates: () => mockCandidates(),
  addMentor: (...a: any[]) => mockAddMentor(...a),
}));

import AdminPanel from '../../app/(drawer)/(adminTabs)/index';
import AddMentor from '../../app/(drawer)/(adminTabs)/addMentor';
import ManageMentors from '../../app/(drawer)/(adminTabs)/manageMentors';
import AdminItemCard from '../admin/AdminItemCard';
import ErrorState from '../common/ErrorState';

const render = async (element: React.ReactElement) => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(element);
  });
  return tree.root;
};
const byId = (root: TestRenderer.ReactTestInstance, testID: string) => root.findAllByProps({ testID })[0]!;

beforeEach(() => {
  mockPush.mockReset();
  mockBack.mockReset();
  mockReplace.mockReset();
  mockAddMentor.mockReset();
  mockCandidates.mockReset().mockResolvedValue([
    { id: 'u1', name: 'Ana', email: 'ana@x.mx' },
    { id: 'u2', name: 'José', email: 'jp@x.mx' },
  ]);
  mockCounts.mockReset().mockResolvedValue({ students: 3, mentors: 0, posts: null, locations: 1, forums: 2, universities: 3 });
});

describe('panel de administración', () => {
  it('cada botón abre una pantalla que existe', async () => {
    const root = await render(<AdminPanel />);
    const sections = ['students', 'mentors', 'posts', 'locations', 'forums', 'universities', 'reports'];
    for (const id of sections) act(() => byId(root, `admin-open-${id}`).props.onPress());

    const targets = mockPush.mock.calls.map(([t]: any[]) => (typeof t === 'string' ? { pathname: t } : t));
    expect(targets).toHaveLength(sections.length);
    for (const { pathname } of targets) {
      expect(fs.existsSync(path.resolve(__dirname, `../../app${pathname}.tsx`))).toBe(true);
    }
    expect(targets.map((t: any) => t.params?.category)).toEqual(['users', undefined, 'posts', 'locations', 'forums', undefined, undefined]);
  });

  it('distingue cero de un total que no se pudo contar', async () => {
    const root = await render(<AdminPanel />);
    expect(byId(root, 'admin-count-mentors').props.children).toBe(0);
    expect(byId(root, 'admin-count-posts').props.children).toBe('—');
    expect(byId(root, 'admin-count-posts').props.accessibilityLabel).toBe('No se pudo cargar el total');
  });
});

describe('AdminItemCard', () => {
  it.each([
    ['users', 1],
    ['mentors', 1],
    ['posts', 0],
    ['locations', 0],
    ['forums', 0],
  ] as const)('en %s ofrece editar solo si se puede', async (category, expected) => {
    const root = await render(
      <AdminItemCard category={category} item={{ id: '1' }} onEdit={() => {}} onDelete={() => {}} />
    );
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Editar').length > 0).toBe(expected === 1);
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Eliminar').length).toBeGreaterThan(0);
  });
});

describe('agregar mentor', () => {
  it('encuentra a la persona sin escribir el acento', async () => {
    const root = await render(<AddMentor />);
    act(() => root.findAllByType(TextInput)[0]!.props.onChangeText('jose '));
    expect(root.findAll((n) => n.props.children === 'jp@x.mx').length).toBeGreaterThan(0);
    expect(root.findAll((n) => n.props.children === 'ana@x.mx')).toHaveLength(0);
  });

  it('si no carga, ofrece reintentar en lugar de decir que no hay usuarios', async () => {
    mockCandidates.mockRejectedValueOnce(new Error('sin red'));
    const root = await render(<AddMentor />);
    expect(JSON.stringify(root.findAllByType(Text).map((n) => n.props.children))).not.toContain('No se encontraron usuarios');
    await act(async () => { root.findByType(ErrorState).props.onRetry(); });
    expect(root.findAllByType(ErrorState)).toHaveLength(0);
    expect(root.findAll((n) => n.props.children === 'ana@x.mx').length).toBeGreaterThan(0);
  });

  it('no manda la alta dos veces mientras guarda', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let finish!: () => void;
    mockAddMentor.mockReturnValue(new Promise<void>((r) => (finish = r)));
    const root = await render(<AddMentor />);
    const row = root.findAll((n) => n.props.children === 'ana@x.mx')[0]!;
    let node: TestRenderer.ReactTestInstance | null = row;
    while (node && !node.props.onPress) node = node.parent;
    act(() => node!.props.onPress());
    act(() => root.findAllByType(TextInput)[0]!.props.onChangeText('Salud, Deportes'));
    await act(async () => { byId(root, 'add-mentor-save').props.onPress(); });
    expect(byId(root, 'add-mentor-save').props.disabled).toBe(true);
    await act(async () => { byId(root, 'add-mentor-save').props.onPress(); });
    expect(mockAddMentor).toHaveBeenCalledTimes(1);
    expect(mockAddMentor).toHaveBeenCalledWith('u1', ['Salud', 'Deportes']);
    await act(async () => finish());
    expect(byId(root, 'add-mentor-save').props.disabled).toBe(false);
    expect(alertSpy).toHaveBeenCalledWith('Éxito', 'Ana ahora es mentor', expect.anything());

    // Regresa a la lista de donde vino; abrir otra dejaba debajo la anterior, sin el mentor nuevo.
    const [, , buttons] = alertSpy.mock.calls.at(-1)! as any[];
    act(() => buttons[0].onPress());
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('gestión de mentores', () => {
  it('al volver de agregar muestra al mentor nuevo', async () => {
    mockMentors.mockReset().mockResolvedValue([{ id: 'u1', name: 'Ana', areas: ['Salud'] }]);
    const root = await render(<ManageMentors />);
    expect(mockMentors).toHaveBeenCalledTimes(1);
    expect(root.findAll((n) => n.props.children === 'José')).toHaveLength(0);

    mockMentors.mockResolvedValue([
      { id: 'u1', name: 'Ana', areas: ['Salud'] },
      { id: 'u2', name: 'José', areas: ['Deportes'] },
    ]);
    await act(async () => mockFocus());
    expect(root.findAll((n) => n.props.children === 'José').length).toBeGreaterThan(0);
  });
});
