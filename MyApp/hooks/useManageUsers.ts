import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '../utils/alerts';
import {
  listAdminItems,
  sortAdminItems,
  deleteAdminItem,
  type AdminItem,
} from '../services/adminService';
import { ADMIN_CATEGORIES, type AdminCategoryConfig } from '../components/admin/adminCategories';
import { DeleteNotAllowedError } from '../utils/adminErrors';
import { filterAdminItems, getSortFieldForCategory, type AdminSortOrder } from '../utils/adminFilters';

import { logError } from '../services/monitoring';
/** Estado y acciones del panel de administración (listar, buscar, ordenar, eliminar). */
export function useManageUsers(initialCategoryId?: string) {
  const [activeCategory, setActiveCategory] = useState<AdminCategoryConfig>(
    () => ADMIN_CATEGORIES.find((c) => c.id === initialCategoryId) ?? ADMIN_CATEGORIES[0]
  );
  const [items, setItems] = useState<AdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<AdminSortOrder>('asc');
  const [sortBy, setSortBy] = useState('name');
  // Solo cuenta la última carga: un mentor y su usuario comparten id, así que mostrar la respuesta
  // tardía de otra categoría haría que «Eliminar» borrara la cuenta en vez del rol.
  const lastRequest = useRef(0);
  const currentCategory = useRef(activeCategory);
  const loadingRef = useRef(true);
  // Última lista pedida al momento de eliminar cada elemento: esa y las anteriores todavía pueden traerlo.
  // No basta con guardar el id, porque un mentor que se quitó se puede volver a agregar.
  const deletedAt = useRef(new Map<string, number>());

  const load = useCallback(async (category: AdminCategoryConfig, { silent = false, notify = false } = {}) => {
    const request = ++lastRequest.current;
    if (!silent) {
      loadingRef.current = true;
      setLoading(true);
      setError(null);
    }
    try {
      const itemsList = await listAdminItems(category.id);
      if (request !== lastRequest.current) return;
      setItems(itemsList.filter(({ id }) => request > (deletedAt.current.get(`${category.id}:${id}`) ?? 0)));
      setError(null);
    } catch (error) {
      logError(`Error fetching ${category.id}`, error);
      if (request !== lastRequest.current) return;
      if (silent) {
        // La lista anterior sigue en pantalla; solo se avisa si la persona pidió actualizar.
        if (notify) Alert.alert('Error', 'No se pudo actualizar la lista. Inténtalo de nuevo.');
        return;
      }
      setItems([]);
      setError(`No se pudieron cargar ${category.article} ${category.name.toLowerCase()}. Revisa tu conexión e inténtalo de nuevo.`);
    } finally {
      if (request === lastRequest.current) {
        loadingRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    load(activeCategory);
  }, [activeCategory, load]);

  const filteredItems = sortAdminItems(
    filterAdminItems(items, activeCategory.id, searchQuery),
    getSortFieldForCategory(activeCategory.id, sortBy),
    sortOrder
  );

  const selectCategory = (category: AdminCategoryConfig) => {
    if (category.id === activeCategory.id) return;
    currentCategory.current = category;
    loadingRef.current = true;
    setItems([]);
    setSearchQuery('');
    setLoading(true);
    setActiveCategory(category);
  };

  const onRefresh = () => {
    setRefreshing(true);
    load(activeCategory, { silent: true, notify: true });
  };

  /** Vuelve a pedir la lista sin quitarla de la pantalla (p. ej. al regresar de editar). */
  const refreshSilently = useCallback(() => {
    if (!loadingRef.current) load(currentCategory.current, { silent: true });
  }, [load]);

  const handleDeleteItem = (itemId: string) => {
    const { id: categoryId, deleteTexts } = activeCategory;
    Alert.alert(deleteTexts.title, deleteTexts.message, [
      { text: 'Cancelar', style: 'cancel' as const },
      {
        text: deleteTexts.action,
        style: 'destructive' as const,
        onPress: async () => {
          try {
            await deleteAdminItem(categoryId, itemId);
            deletedAt.current.set(`${categoryId}:${itemId}`, lastRequest.current);
            if (currentCategory.current.id === categoryId) {
              setItems((current) => current.filter((item) => item.id !== itemId));
            }
            Alert.alert('Listo', deleteTexts.done);
          } catch (error) {
            if (error instanceof DeleteNotAllowedError) {
              Alert.alert('No se puede eliminar', error.message);
              return;
            }
            logError(`Error deleting ${categoryId}`, error);
            Alert.alert('Error', deleteTexts.failed);
          }
        },
      },
    ]);
  };

  const toggleSortOrder = () => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));

  return {
    categories: ADMIN_CATEGORIES,
    activeCategory,
    setActiveCategory: selectCategory,
    items,
    filteredItems,
    loading,
    refreshing,
    error,
    reload: () => load(activeCategory),
    refreshSilently,
    searchQuery,
    setSearchQuery,
    sortOrder,
    sortBy,
    setSortBy,
    toggleSortOrder,
    onRefresh,
    handleDeleteItem,
  };
}
