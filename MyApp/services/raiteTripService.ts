import { supabase } from './supabase/client';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';

// Raites programados. «Pedir raite» entre amigos vive en raiteService.

export type SeatStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface RaitePerson {
  id: string;
  name: string;
  photo?: string;
}

export interface RaiteTrip {
  id: string;
  driver: RaitePerson;
  origin: string;
  destination: string;
  departsAt: string;
  departureTz: string;
  seats: number;
  seatsTaken: number;
  notes: string;
  status: 'active' | 'cancelled';
  university: string;
}

export interface RaiteSeat {
  passenger: RaitePerson;
  status: SeatStatus;
}

/** Raite en el que participo, como conductor o como pasajero. */
export interface MyRaite {
  trip: RaiteTrip;
  /** Mi lugar si voy de pasajero; null si manejo yo. */
  seat: SeatStatus | null;
  pendingRequests: number;
}

export interface RaiteDetail {
  trip: RaiteTrip;
  mySeat: SeatStatus | null;
  /** Solicitudes y pasajeros; solo los recibe quien maneja. */
  seats: RaiteSeat[];
}

export interface NewRaite {
  origin: string;
  destination: string;
  departsAt: Date;
  departureTz: string;
  seats: number;
  notes: string;
}

/** Motivo por el que el servidor no hizo la operación. */
export type RaiteFailure =
  | 'not_verified' | 'adult_required' | 'invalid_text' | 'invalid_seats' | 'invalid_departure' | 'invalid_timezone'
  | 'too_many_active' | 'not_found' | 'own_raite' | 'already_requested' | 'cancelled' | 'departed' | 'full'
  | 'not_pending' | 'not_active';

export class RaiteError extends Error {
  constructor(readonly status: RaiteFailure) {
    super(`Raite rechazado: ${status}`);
    this.name = 'RaiteError';
  }
}

const TRIP_SELECT =
  'id, driver_id, origin, destination, departs_at, departure_tz, seats, seats_taken, notes, status, university, ' +
  'driver:profiles!raites_driver_id_fkey(name, photo_url)';
const LIST_LIMIT = 200;
const MINE_LIMIT = 50;

type PersonRow = { name: string; photo_url: string | null } | null;
type TripRow = {
  id: string;
  driver_id: string;
  origin: string;
  destination: string;
  departs_at: string;
  departure_tz: string;
  seats: number;
  seats_taken: number;
  notes: string;
  status: 'active' | 'cancelled';
  university: string;
  driver: PersonRow;
};
type SeatRow = { passenger_id: string; status: SeatStatus; passenger: PersonRow };

const toPerson = (id: string, row: PersonRow): RaitePerson => ({
  id,
  name: row?.name?.trim() || 'Usuario',
  photo: row?.photo_url ?? undefined,
});

const toTrip = (row: TripRow): RaiteTrip => ({
  id: row.id,
  driver: toPerson(row.driver_id, row.driver),
  origin: row.origin,
  destination: row.destination,
  departsAt: row.departs_at,
  departureTz: row.departure_tz,
  seats: row.seats,
  seatsTaken: row.seats_taken,
  notes: row.notes,
  status: row.status,
  university: row.university,
});

// Raites de otras personas de mi universidad que aún no salen, por hora de salida. La RLS ya lo limita, pero un
// admin ve los de todas las universidades, así que se filtra también aquí.
export const listAvailableRaites = async (userId: string, university: string): Promise<RaiteTrip[]> => {
  const { data, error } = await supabase
    .from('raites')
    .select(TRIP_SELECT)
    .eq('status', 'active')
    .eq('university', university)
    .neq('driver_id', userId)
    .gt('departs_at', new Date().toISOString())
    .order('departs_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return (data as unknown as TripRow[]).map(toTrip);
};

const isOpen = ({ trip }: MyRaite): boolean => trip.status === 'active' && Date.parse(trip.departsAt) > Date.now();

// Primero los que están por salir, del más cercano al más lejano; después el historial, del más reciente al más viejo.
const byRelevance = (a: MyRaite, b: MyRaite): number => {
  if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
  const difference = Date.parse(a.trip.departsAt) - Date.parse(b.trip.departsAt);
  return isOpen(a) ? difference : -difference;
};

export const listMyRaites = async (userId: string): Promise<MyRaite[]> => {
  const [driving, riding] = await Promise.all([
    supabase
      .from('raites')
      .select(`${TRIP_SELECT}, requests:raite_seats(status)`)
      .eq('driver_id', userId)
      .order('departs_at', { ascending: false })
      .limit(MINE_LIMIT),
    supabase
      .from('raite_seats')
      .select(`status, trip:raites!raite_seats_raite_id_fkey(${TRIP_SELECT})`)
      .eq('passenger_id', userId)
      .order('created_at', { ascending: false })
      .limit(MINE_LIMIT),
  ]);
  if (driving.error) throw driving.error;
  if (riding.error) throw riding.error;

  const asDriver = (driving.data as unknown as (TripRow & { requests: { status: SeatStatus }[] })[]).map((row) => ({
    trip: toTrip(row),
    seat: null,
    pendingRequests: row.requests.filter((request) => request.status === 'pending').length,
  }));
  // trip es null si hay un bloqueo con quien maneja: ese raite ya no se muestra.
  const asPassenger = (riding.data as unknown as { status: SeatStatus; trip: TripRow | null }[]).flatMap((row) =>
    row.trip ? [{ trip: toTrip(row.trip), seat: row.status, pendingRequests: 0 }] : [],
  );
  return [...asDriver, ...asPassenger].sort(byRelevance);
};

// null si el raite ya no existe o no me toca verlo.
export const getRaiteDetail = async (raiteId: string, userId: string): Promise<RaiteDetail | null> => {
  const { data, error } = await supabase.from('raites').select(TRIP_SELECT).eq('id', raiteId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const trip = toTrip(data as unknown as TripRow);

  const { data: seatData, error: seatError } = await supabase
    .from('raite_seats')
    .select('passenger_id, status, passenger:profiles!raite_seats_passenger_id_fkey(name, photo_url)')
    .eq('raite_id', raiteId)
    .order('created_at', { ascending: true });
  if (seatError) throw seatError;
  const rows = seatData as unknown as SeatRow[];

  return {
    trip,
    mySeat: rows.find((row) => row.passenger_id === userId)?.status ?? null,
    seats:
      trip.driver.id === userId
        ? rows.map((row) => ({ passenger: toPerson(row.passenger_id, row.passenger), status: row.status }))
        : [],
  };
};

type RpcResult = { status: 'ok' | RaiteFailure; id?: string };

const unwrap = ({ data, error }: { data: unknown; error: unknown }): RpcResult => {
  if (error) throw mapServerContentError(error);
  const result = data as RpcResult;
  if (result.status !== 'ok') throw new RaiteError(result.status);
  return result;
};

export const publishRaite = async (raite: NewRaite): Promise<string> => {
  [raite.origin, raite.destination, raite.notes].forEach(assertCleanContent);
  const result = unwrap(
    await supabase.rpc('publish_raite', {
      p_origin: raite.origin,
      p_destination: raite.destination,
      p_departs_at: raite.departsAt.toISOString(),
      p_departure_tz: raite.departureTz,
      p_seats: raite.seats,
      p_notes: raite.notes,
    }),
  );
  return result.id as string;
};

// La base guarda origen y destino con los espacios juntos; btrim solo quita espacios, también en las notas.
const trimSpaces = (text: string): string => text.replace(/^ +| +$/g, '');
const asSaved = (place: string): string => trimSpaces(place.replace(/[\s\u115F\u1160\u3164\uFFA0]+/g, ' '));

// Id del raite que ya se guardó con esos mismos datos, o null. Para reintentar cuando no se supo si llegó.
export const findPublishedRaite = async (userId: string, raite: NewRaite): Promise<string | null> => {
  const { data, error } = await supabase
    .from('raites')
    .select('id, origin, destination, notes')
    .eq('driver_id', userId)
    .eq('status', 'active')
    .eq('departs_at', raite.departsAt.toISOString())
    .eq('departure_tz', raite.departureTz)
    .eq('seats', raite.seats);
  if (error) throw error;
  const same = data.find(
    (row) =>
      row.origin === asSaved(raite.origin) &&
      row.destination === asSaved(raite.destination) &&
      row.notes === trimSpaces(raite.notes),
  );
  return same?.id ?? null;
};

export const requestSeat = async (raiteId: string): Promise<void> => {
  unwrap(await supabase.rpc('request_raite_seat', { p_raite_id: raiteId }));
};

export const respondToSeat = async (raiteId: string, passengerId: string, accept: boolean): Promise<void> => {
  unwrap(
    await supabase.rpc('respond_raite_seat', { p_raite_id: raiteId, p_passenger_id: passengerId, p_accept: accept }),
  );
};

export const cancelSeat = async (raiteId: string): Promise<void> => {
  unwrap(await supabase.rpc('cancel_raite_seat', { p_raite_id: raiteId }));
};

export const cancelRaite = async (raiteId: string): Promise<void> => {
  unwrap(await supabase.rpc('cancel_raite', { p_raite_id: raiteId }));
};

// Solo un admin puede (RLS). Un trigger avisa a los pasajeros aceptados.
export const deleteRaite = async (raiteId: string): Promise<void> => {
  const { error } = await supabase.from('raites').delete().eq('id', raiteId);
  if (error) throw error;
};
