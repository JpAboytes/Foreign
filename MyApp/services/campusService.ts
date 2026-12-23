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

const CAMPUS_SELECT = 'id, university, short_name, campus, city, state, latitude, longitude';

// null si el campus ya no está activo.
export const getCampus = async (id: string): Promise<Campus | null> => {
  const { data, error } = await supabase.from('campuses').select(CAMPUS_SELECT).eq('id', id).maybeSingle();
  if (error) {
    logError('Error obteniendo el campus', error);
    throw error;
  }
  return data ? campusFromRow(data) : null;
};

// Campus activos. Se leen de la base en cada uso: agregar uno no requiere publicar otra versión.
export const getActiveCampuses = async (): Promise<Campus[]> => {
  const { data, error } = await supabase
    .from('campuses')
    .select(CAMPUS_SELECT)
    .eq('is_active', true)
    .order('short_name')
    .order('campus');
  if (error) {
    logError('Error obteniendo campus', error);
    throw error;
  }
  return (data ?? []).map(campusFromRow);
};
