import React from 'react';
import { Alert } from '../../utils/alerts';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockList: any = jest.fn();
const mockDelete: any = jest.fn();
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, MaterialIcons: icon, FontAwesome5: icon, MaterialCommunityIcons: icon };
});
jest.mock('../../services/adminService', () => ({
  ...(jest.requireActual('../../services/adminService') as object),
  listAdminItems: (...a: any[]) => mockList(...a),
  deleteAdminItem: (...a: any[]) => mockDelete(...a),
}));

import { DeleteNotAllowedError } from '../../utils/adminErrors';
import { useManageUsers } from '../useManageUsers';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

async function mount(initial?: string) {
  const ref: { current: ReturnType<typeof useManageUsers> } = { current: null as any };
  function Harness() {
    ref.current = useManageUsers(initial);
    return null;
  }
  await act(async () => {
    TestRenderer.create(<Harness />);
  });
  return ref;
}

const category = (ref: { current: ReturnType<typeof useManageUsers> }, id: string) =>
  ref.current.categories.find((c) => c.id === id)!;
const ids = (ref: { current: ReturnType<typeof useManageUsers> }) => ref.current.filteredItems.map((i) => i.id);

const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const confirm = () => (alertSpy.mock.calls.at(-1)![2] as any[]).find((b) => b.style === 'destructive').onPress();

const users = [{ id: 'u2', name: 'Beto' }, { id: 'u1', name: 'Ana' }];

beforeEach(() => {
  mockList.mockReset().mockResolvedValue(users);
  mockDelete.mockReset().mockResolvedValue(undefined);
  alertSpy.mockClear();
});

describe('useManageUsers', () => {
  it('abre la categoría pedida y, si no existe, estudiantes', async () => {
    expect((await mount('posts')).current.activeCategory.id).toBe('posts');
    expect(mockList).toHaveBeenLastCalledWith('posts');
    expect((await mount('otra')).current.activeCategory.id).toBe('users');
  });

  it('ignora la respuesta tardía de la categoría anterior', async () => {
    const slowMentors = deferred<any[]>();
    const slowUsers = deferred<any[]>();
    mockList.mockImplementation((c: string) => (c === 'mentors' ? slowMentors.promise : slowUsers.promise));
    const ref = await mount('mentors');
    await act(async () => ref.current.setActiveCategory(category(ref, 'users')));
    // Llega tarde la lista de mentores: sus ids son también ids de usuario.
    await act(async () => slowMentors.resolve([{ id: 'm1', name: 'Mentor' }]));
    expect(ids(ref)).toEqual([]);
    expect(ref.current.loading).toBe(true);
    await act(async () => slowUsers.resolve(users));
    expect(ids(ref)).toEqual(['u1', 'u2']);
    expect(ref.current.loading).toBe(false);
  });

  it('al cambiar de categoría no deja en pantalla los elementos anteriores', async () => {
    const ref = await mount('users');
    mockList.mockReturnValue(new Promise(() => {}));
    await act(async () => ref.current.setActiveCategory(category(ref, 'posts')));
    expect(ref.current.loading).toBe(true);
    expect(ref.current.items).toEqual([]);
  });

  it('elimina solo tras confirmar y conserva la búsqueda', async () => {
    const ref = await mount('users');
    await act(async () => ref.current.setSearchQuery('a'));
    expect(ids(ref)).toEqual(['u1']);
    act(() => ref.current.handleDeleteItem('u1'));
    expect(mockDelete).not.toHaveBeenCalled();
    await act(async () => confirm());
    expect(mockDelete).toHaveBeenCalledWith('users', 'u1');
    expect(ref.current.items.map((i) => i.id)).toEqual(['u2']);
    expect(ids(ref)).toEqual([]);
  });

  it('quitar a un mentor aclara que la cuenta no se borra', async () => {
    const ref = await mount('mentors');
    act(() => ref.current.handleDeleteItem('u1'));
    expect(alertSpy).toHaveBeenLastCalledWith(
      'Quitar mentor',
      'Dejará de aparecer como mentor. Su cuenta no se borra.',
      expect.anything()
    );
  });

  it('si termina de quitar a un mentor en otra categoría, no oculta al usuario', async () => {
    const pending = deferred<void>();
    mockDelete.mockReturnValue(pending.promise);
    const ref = await mount('mentors');
    act(() => ref.current.handleDeleteItem('u1'));
    act(() => { confirm(); });
    await act(async () => ref.current.setActiveCategory(category(ref, 'users')));
    await act(async () => pending.resolve());
    expect(ids(ref)).toEqual(['u1', 'u2']);
  });

  it('si falla el borrado, conserva el elemento y avisa', async () => {
    mockDelete.mockRejectedValue(new Error('boom'));
    const ref = await mount('locations');
    act(() => ref.current.handleDeleteItem('u1'));
    await act(async () => confirm());
    expect(ref.current.items).toHaveLength(2);
    expect(alertSpy).toHaveBeenLastCalledWith('Error', 'No se pudo eliminar la ubicación.');
  });

  it('si la cuenta no se puede eliminar, dice por qué', async () => {
    mockDelete.mockRejectedValue(new DeleteNotAllowedError('No se puede eliminar a un administrador'));
    const ref = await mount('users');
    act(() => ref.current.handleDeleteItem('u1'));
    await act(async () => confirm());
    expect(ref.current.items).toHaveLength(2);
    expect(alertSpy).toHaveBeenLastCalledWith('No se puede eliminar', 'No se puede eliminar a un administrador');
  });

  it('muestra el error de carga y reload se recupera', async () => {
    mockList.mockRejectedValueOnce(new Error('boom'));
    const ref = await mount('posts');
    expect(ref.current.error).toContain('No se pudieron cargar las publicaciones');
    await act(async () => ref.current.reload());
    expect(ref.current.error).toBeNull();
    expect(ref.current.items).toHaveLength(2);
  });

  it('refreshSilently trae los cambios sin borrar la búsqueda ni la lista si falla', async () => {
    const ref = await mount('users');
    await act(async () => ref.current.setSearchQuery('an'));
    mockList.mockResolvedValue([{ id: 'u1', name: 'Ana María' }]);
    await act(async () => ref.current.refreshSilently());
    expect((ref.current.filteredItems[0] as any).name).toBe('Ana María');
    expect(ref.current.searchQuery).toBe('an');
    mockList.mockRejectedValue(new Error('boom'));
    await act(async () => ref.current.refreshSilently());
    expect(ref.current.items).toHaveLength(1);
    expect(ref.current.error).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('al deslizar para actualizar avisa si falla', async () => {
    const ref = await mount('users');
    mockList.mockRejectedValue(new Error('boom'));
    await act(async () => ref.current.onRefresh());
    expect(ref.current.refreshing).toBe(false);
    expect(ref.current.items).toHaveLength(2);
    expect(alertSpy).toHaveBeenCalledWith('Error', 'No se pudo actualizar la lista. Inténtalo de nuevo.');
  });

  it('una lista pedida antes de eliminar no regresa lo eliminado', async () => {
    const ref = await mount('users');
    const slow = deferred<any[]>();
    mockList.mockReturnValueOnce(slow.promise);
    act(() => ref.current.onRefresh());
    act(() => ref.current.handleDeleteItem('u1'));
    await act(async () => confirm());
    await act(async () => slow.resolve(users));
    expect(ids(ref)).toEqual(['u2']);
    expect(ref.current.refreshing).toBe(false);
  });

  it('si vuelven a agregar al mentor que quitaste, la lista siguiente lo muestra', async () => {
    const ref = await mount('mentors');
    act(() => ref.current.handleDeleteItem('u1'));
    await act(async () => confirm());
    expect(ids(ref)).toEqual(['u2']);
    await act(async () => ref.current.refreshSilently());
    expect(ids(ref)).toEqual(['u1', 'u2']);
  });
});
