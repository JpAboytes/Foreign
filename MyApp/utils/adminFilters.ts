import type {
  AdminCategory,
  AdminItem,
  AdminUser,
  AdminMentor,
  AdminPost,
  AdminLocation,
  AdminForum,
} from '../services/adminService';
import { matchesSearch } from './profileOptions';

export type AdminSortOrder = 'asc' | 'desc';
export interface AdminSortOption {
  id: string;
  label: string;
}

/** Campo de orden efectivo según la categoría y el criterio elegido. */
export function getSortFieldForCategory(category: AdminCategory, sortBy: string): string {
  switch (category) {
    case 'users':
      return sortBy === 'createdAt' ? 'createdAt' : sortBy === 'email' ? 'email' : 'name';
    case 'mentors':
      return sortBy === 'createdAt' ? 'createdAt' : sortBy === 'specialty' ? 'specialty' : 'name';
    case 'posts':
      return sortBy === 'createdAt' ? 'createdAt' : sortBy === 'userName' ? 'userName' : 'caption';
    case 'locations':
      return sortBy === 'createdAt' ? 'createdAt' : sortBy === 'type' ? 'type' : 'title';
    case 'forums':
      return sortBy === 'createdAt' ? 'createdAt' : sortBy === 'authorName' ? 'authorName' : 'title';
    default:
      return 'name';
  }
}

/** Opciones de orden que muestra la barra de cada categoría. */
export function getSortOptions(category: AdminCategory): AdminSortOption[] {
  switch (category) {
    case 'users':
      return [
        { id: 'name', label: 'Nombre' },
        { id: 'email', label: 'Email' },
        { id: 'createdAt', label: 'Fecha' },
      ];
    case 'mentors':
      return [
        { id: 'name', label: 'Nombre' },
        { id: 'specialty', label: 'Especialidad' },
        { id: 'createdAt', label: 'Fecha' },
      ];
    case 'posts':
      return [
        { id: 'caption', label: 'Título' },
        { id: 'userName', label: 'Usuario' },
        { id: 'createdAt', label: 'Fecha' },
      ];
    case 'locations':
      return [
        { id: 'title', label: 'Nombre' },
        { id: 'type', label: 'Tipo' },
        { id: 'createdAt', label: 'Fecha' },
      ];
    case 'forums':
      return [
        { id: 'title', label: 'Título' },
        { id: 'authorName', label: 'Autor' },
        { id: 'createdAt', label: 'Fecha' },
      ];
    default:
      return [
        { id: 'name', label: 'Nombre' },
        { id: 'createdAt', label: 'Fecha' },
      ];
  }
}

const has = (query: string, ...fields: (string | undefined)[]) => matchesSearch(fields.filter(Boolean).join(' '), query);

/** Filtra por texto (sin distinguir mayúsculas ni acentos) según los campos de cada categoría. */
export function filterAdminItems(items: AdminItem[], category: AdminCategory, query: string): AdminItem[] {
  return items.filter((item) => {
    switch (category) {
      case 'users':
        return has(query, (item as AdminUser).name, (item as AdminUser).email);
      case 'mentors':
        return has(query, (item as AdminMentor).name, (item as AdminMentor).specialty);
      case 'posts':
        return has(query, (item as AdminPost).caption, (item as AdminPost).userName);
      case 'locations':
        return has(query, (item as AdminLocation).title, (item as AdminLocation).description);
      case 'forums':
        return has(query, (item as AdminForum).title, (item as AdminForum).authorName);
      default:
        return false;
    }
  });
}
