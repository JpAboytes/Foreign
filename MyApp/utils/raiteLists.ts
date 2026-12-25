import type { MyRaite, RaiteTrip } from '../services/raiteTripService';
import { normalizeText } from './profileOptions';
import { dayKey, toZoned } from './raiteDates';

/** Raites que salen de o van a la ciudad, el día elegido en la hora del lugar de salida. */
export const filterRaites = (trips: RaiteTrip[], city: string, day: string): RaiteTrip[] => {
  const wanted = normalizeText(city);
  return trips.filter(
    (trip) =>
      (!wanted || [trip.origin, trip.destination].some((place) => normalizeText(place).includes(wanted))) &&
      (!day || dayKey(toZoned(trip.departsAt, trip.departureTz)) === day),
  );
};

/** Estado corto de un raite propio para su tarjeta. */
export const myRaiteLabel = ({ trip, seat, pendingRequests }: MyRaite, now = Date.now()): string => {
  if (seat === 'rejected') return 'Sin lugar';
  if (trip.status === 'cancelled') return 'Cancelado';
  if (seat === 'cancelled') return 'Lo cancelaste';
  if (Date.parse(trip.departsAt) <= now) return 'Ya salió';
  if (seat === 'pending') return 'Pendiente';
  if (seat === 'accepted') return 'Tienes lugar';
  if (pendingRequests > 0) return pendingRequests === 1 ? '1 solicitud' : `${pendingRequests} solicitudes`;
  return `${trip.seats - trip.seatsTaken} de ${trip.seats} libres`;
};
