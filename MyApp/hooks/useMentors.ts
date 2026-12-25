import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useUser } from '../context/UserContext';
import { getMentors, getMentorsByUniversity, Mentor } from '../services/mentorService';
import { excludeBlocked } from '../services/moderationService';
import { useBlockedIds } from './useBlockedIds';

import { logError } from '../services/monitoring';

const matchesSearch = (mentor: Mentor, term: string) =>
  mentor.name.toLowerCase().includes(term) ||
  !!mentor.university?.toLowerCase().includes(term) ||
  !!mentor.topics?.some((topic) => topic.toLowerCase().includes(term));

export function useMentors(userUniversity?: string) {
  const { user } = useUser();
  const { blockedIds, ready: blocksReady } = useBlockedIds(user?.id);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<{
    university: string | null;
    searchTerm: string;
  }>({
    university: userUniversity || null,
    searchTerm: ''
  });
  // Solo cuenta la última carga: al cambiar de filtro, la respuesta del anterior puede llegar después.
  const lastRequest = useRef(0);
  
  // Cargar mentores
  const loadMentors = useCallback(async () => {
    const request = ++lastRequest.current;
    setError(null);
    try {
      const loadedMentors = filter.university
        ? await getMentorsByUniversity(filter.university)
        : await getMentors();
      if (request !== lastRequest.current) return;
      setMentors(loadedMentors);
    } catch (error) {
      logError('Error cargando mentores', error);
      if (request !== lastRequest.current) return;
      setError('No pudimos cargar los mentores.');
    }
    setLoading(false);
    setRefreshing(false);
  }, [filter.university]);
  
  // Carga inicial y al cambiar de universidad: los mentores del filtro anterior no se quedan en pantalla
  useEffect(() => {
    setMentors([]);
    setLoading(true);
    loadMentors();
  }, [loadMentors]);
  
  const filteredMentors = useMemo(() => {
    const visible = excludeBlocked(mentors, blockedIds, (mentor) => mentor.uid);
    const term = filter.searchTerm.toLowerCase().trim();
    return term ? visible.filter((mentor) => matchesSearch(mentor, term)) : visible;
  }, [mentors, blockedIds, filter.searchTerm]);
  
  // Actualizar filtros
  const updateFilter = (newFilter: Partial<typeof filter>) => {
    setFilter(prev => ({ ...prev, ...newFilter }));
  };
  
  // Refrescar mentores
  const refreshMentors = () => {
    setRefreshing(true);
    loadMentors();
  };
  
  // Reintentar tras un error: vuelve a mostrar el estado de carga
  const reload = () => {
    setLoading(true);
    loadMentors();
  };
  
  return {
    mentors: filteredMentors,
    // Espera a los bloqueos para no mostrar un momento a quien ya bloqueó.
    loading: loading || !blocksReady,
    refreshing,
    error,
    reload,
    filter,
    updateFilter,
    refreshMentors
  };
}
