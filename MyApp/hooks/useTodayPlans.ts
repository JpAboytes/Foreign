import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listUpcomingPlans, type Plan } from '../services/planService';
import { logError } from '../services/monitoring';
import { isPlanToday } from '../utils/planDates';

// Lo que falta del día en el lugar del plan, aunque tenga 25 horas por el cambio de horario.
const REST_OF_DAY_MS = 25 * 60 * 60 * 1000;

/** Planes de hoy que aún no empiezan; null mientras no se sabe o si Planes está apagado. */
export function useTodayPlans(userId: string | null | undefined, campusId: string | null, enabled: boolean) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    request.current += 1;
    const current = request.current;
    if (!enabled || !userId) {
      setPlans(null);
      return;
    }
    try {
      const next = await listUpcomingPlans(userId, campusId, new Date(Date.now() + REST_OF_DAY_MS));
      if (current === request.current) setPlans(next.filter((plan) => isPlanToday(plan.startsAt, plan.startsTz)));
    } catch (error) {
      // Es un extra de Inicio: si falla, se queda lo que había.
      logError('Error cargando los planes de hoy', error);
    }
  }, [userId, campusId, enabled]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );

  return { plans, refresh };
}
