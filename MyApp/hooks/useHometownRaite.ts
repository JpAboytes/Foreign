import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { excludeBlocked, getBlockedIds } from '../services/moderationService';
import { listAvailableRaites, type RaiteTrip } from '../services/raiteTripService';
import { getVerifiedUniversity } from '../services/universityService';
import { logError } from '../services/monitoring';
import { isHometown } from '../utils/raitePlaces';

/** El próximo raite con lugar hacia la tierra de la persona; null si no hay o no ha verificado su correo. */
export function useHometownRaite(userId: string | null | undefined, home: string | undefined, enabled: boolean) {
  const [trip, setTrip] = useState<RaiteTrip | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !userId || !home) {
        setTrip(null);
        return;
      }
      let active = true;
      const find = async (): Promise<RaiteTrip | null> => {
        const university = await getVerifiedUniversity(userId);
        if (!university) return null;
        const [trips, blocked] = await Promise.all([listAvailableRaites(userId, university), getBlockedIds(userId)]);
        return (
          excludeBlocked(trips, blocked, (item) => item.driver.id).find(
            (item) => item.seatsTaken < item.seats && isHometown(item.destination, home),
          ) ?? null
        );
      };
      find()
        .then((found) => active && setTrip(found))
        // Es un extra de Inicio: si falla, no se muestra.
        .catch((error) => logError('Error buscando raites a tu tierra', error));
      return () => {
        active = false;
      };
    }, [userId, home, enabled]),
  );

  return trip;
}
