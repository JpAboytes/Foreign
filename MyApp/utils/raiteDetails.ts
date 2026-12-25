import type { RaiteDetail, RaiteTrip } from '../services/raiteTripService';
import { formatDeparture } from './raiteDates';

export type RaiteState =
  | 'driving' | 'open' | 'full' | 'pending' | 'accepted' | 'rejected' | 'seat_cancelled' | 'cancelled' | 'departed';

/** En qué está el raite para quien lo mira. */
export const raiteState = (
  { trip, mySeat }: Pick<RaiteDetail, 'trip' | 'mySeat'>,
  userId: string | undefined,
  now = Date.now(),
): RaiteState => {
  // El rechazo va primero: a esa persona no le cambió nada que después se cancelara.
  if (mySeat === 'rejected') return 'rejected';
  if (trip.status === 'cancelled') return 'cancelled';
  if (Date.parse(trip.departsAt) <= now) return 'departed';
  if (trip.driver.id === userId) return 'driving';
  if (mySeat === 'cancelled') return 'seat_cancelled';
  if (mySeat) return mySeat;
  return trip.seatsTaken >= trip.seats ? 'full' : 'open';
};

/** Datos del viaje para compartir con alguien de confianza. */
export const tripSummary = (trip: RaiteTrip): string =>
  [
    `Voy en raite de ${trip.origin} a ${trip.destination}.`,
    `Sale: ${formatDeparture(trip.departsAt, trip.departureTz, true)} (hora de ${trip.origin}).`,
    `Maneja: ${trip.driver.name}, con correo de ${trip.university} verificado.`,
    'Te aviso cuando llegue.',
  ].join('\n');
