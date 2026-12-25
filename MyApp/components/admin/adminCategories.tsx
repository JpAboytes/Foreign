import React from 'react';
import { Ionicons, MaterialIcons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import type { AdminCategory } from '../../services/adminService';

export interface AdminCategoryConfig {
  id: AdminCategory;
  name: string;
  article: 'los' | 'las';
  icon: React.ReactElement;
  deleteTexts: { title: string; message: string; action: string; done: string; failed: string };
}

const NO_UNDO = 'Esta acción no se puede deshacer.';

export const ADMIN_CATEGORIES: AdminCategoryConfig[] = [
  {
    id: 'users',
    name: 'Estudiantes',
    article: 'los',
    icon: <Ionicons name="person-outline" size={24} color="#b388ff" />,
    deleteTexts: {
      title: 'Eliminar estudiante',
      message: `Se borrará su cuenta con todo su contenido. ${NO_UNDO}`,
      action: 'Eliminar',
      done: 'Cuenta eliminada.',
      failed: 'No se pudo eliminar la cuenta.',
    },
  },
  {
    id: 'mentors',
    name: 'Mentores',
    article: 'los',
    icon: <FontAwesome5 name="chalkboard-teacher" size={22} color="#b388ff" />,
    deleteTexts: {
      title: 'Quitar mentor',
      message: 'Dejará de aparecer como mentor. Su cuenta no se borra.',
      action: 'Quitar',
      done: 'Ya no es mentor.',
      failed: 'No se pudo quitar al mentor.',
    },
  },
  {
    id: 'posts',
    name: 'Publicaciones',
    article: 'las',
    icon: <MaterialCommunityIcons name="post-outline" size={24} color="#b388ff" />,
    deleteTexts: {
      title: 'Eliminar publicación',
      message: `¿Eliminar esta publicación? ${NO_UNDO}`,
      action: 'Eliminar',
      done: 'Publicación eliminada.',
      failed: 'No se pudo eliminar la publicación.',
    },
  },
  {
    id: 'locations',
    name: 'Ubicaciones',
    article: 'las',
    icon: <MaterialIcons name="location-on" size={24} color="#b388ff" />,
    deleteTexts: {
      title: 'Eliminar ubicación',
      message: `¿Eliminar esta ubicación? ${NO_UNDO}`,
      action: 'Eliminar',
      done: 'Ubicación eliminada.',
      failed: 'No se pudo eliminar la ubicación.',
    },
  },
  {
    id: 'forums',
    name: 'Foros',
    article: 'los',
    icon: <MaterialCommunityIcons name="forum-outline" size={24} color="#b388ff" />,
    deleteTexts: {
      title: 'Eliminar foro',
      message: `¿Eliminar esta pregunta del foro? ${NO_UNDO}`,
      action: 'Eliminar',
      done: 'Pregunta eliminada.',
      failed: 'No se pudo eliminar la pregunta.',
    },
  },
];
