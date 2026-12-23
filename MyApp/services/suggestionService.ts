import { supabase } from './supabase/client';
import { capitalize } from '../utils/profileOptions';

import { logError } from './monitoring';

export interface Suggestion {
  id: string;
  name: string;
  photo?: string;
  university?: string;
  originState?: string;
  sameCampus: boolean;
  sameState: boolean;
  sharedInterests: string[];
}

// Personas afines, ya ordenadas por la base. suggest_people deja fuera a amigos, solicitudes
// pendientes, bloqueados y a quien apagó «Aparecer en sugerencias».
export const getSuggestions = async (limit = 20): Promise<Suggestion[]> => {
  const { data, error } = await supabase.rpc('suggest_people', { p_limit: limit });
  if (error) {
    logError('Error obteniendo sugerencias', error);
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    photo: row.photo_url || undefined,
    university: row.university || undefined,
    originState: row.origin_state || undefined,
    sameCampus: row.same_campus,
    sameState: row.same_state,
    sharedInterests: row.shared_interests ?? [],
  }));
};

/** Todo lo que tienen en común, un motivo por etiqueta. */
export const suggestionReasons = (suggestion: Suggestion): string[] => [
  ...(suggestion.sameCampus ? ['Mismo campus'] : []),
  ...(suggestion.sameState ? [`También es de ${suggestion.originState}`] : []),
  ...suggestion.sharedInterests.map(capitalize),
];

/** El motivo principal en una frase corta. */
export const suggestionSummary = ({ sameCampus, sameState, originState, sharedInterests }: Suggestion): string => {
  if (sameCampus && sameState) return `De tu campus y también es de ${originState}`;
  const place = sameCampus ? 'De tu campus' : sameState ? `También es de ${originState}` : '';
  const interests = sharedInterests.slice(0, 2).join(' y ');
  if (!interests) return place;
  return place ? `${place}. En común: ${interests}` : `En común: ${interests}`;
};
