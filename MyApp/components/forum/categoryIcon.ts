import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Icono de una categoría, que viene de la base; `undefined` si esta versión de la app no lo tiene. */
export const categoryIcon = (name?: string): IconName | undefined =>
  name && Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name) ? (name as IconName) : undefined;
