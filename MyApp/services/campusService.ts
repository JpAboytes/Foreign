import { supabase } from './supabase/client';
import type { Tables } from '../types/supabase';

import { logError } from './monitoring';

export interface Campus {
  id: string;
  university: string;
  shortName: string;
  campus: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
}

type CampusRow = Omit<Tables<'campuses'>, 'created_at' | 'is_active'>;

const campusFromRow = (row: CampusRow): Campus => ({
  id: row.id,
  university: row.university,
  shortName: row.short_name,
  campus: row.campus,
  city: row.city,
  state: row.state,
  latitude: row.latitude,
  longitude: row.longitude,
});

export const campusLabel = (campus: Campus): string => `${campus.shortName}, ${campus.campus}`;

// Campus activos. Se leen de la base en cada uso: agregar uno no requiere publicar otra versión.
export const getActiveCampuses = async (): Promise<Campus[]> => {
  const { data, error } = await supabase
    .from('campuses')
    .select('id, university, short_name, campus, city, state, latitude, longitude')
    .eq('is_active', true)
    .order('short_name')
    .order('campus');
  if (error) {
    logError('Error obteniendo campus', error);
    throw error;
  }
  return (data ?? []).map(campusFromRow);
};
