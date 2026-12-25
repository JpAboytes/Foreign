import { ObjectionableContentError } from './contentFilter';
import { RaiteError, type RaiteFailure } from '../services/raiteTripService';

const MESSAGES: Record<RaiteFailure, string> = {
  not_verified: 'Verifica tu correo de la universidad para usar Raites.',
  adult_required: 'Para publicar o pedir raites confirma que tienes 18 años o más.',
  invalid_text: 'Revisa el origen, el destino y las notas.',
  invalid_seats: 'Elige entre 1 y 8 lugares.',
  invalid_departure: 'Elige una salida dentro de los próximos 30 días.',
  invalid_timezone: 'No reconocemos la zona horaria de tu teléfono.',
  too_many_active: 'Ya tienes 5 raites activos. Cancela uno o espera a que salga.',
  not_found: 'Este raite ya no está disponible.',
  own_raite: 'Este raite es tuyo.',
  already_requested: 'Ya habías pedido lugar en este raite.',
  cancelled: 'Este raite se canceló.',
  departed: 'Este raite ya salió.',
  full: 'Ya no hay lugares en este raite.',
  not_pending: 'Esa solicitud ya no está pendiente.',
  not_active: 'Ese lugar ya estaba cancelado.',
};

/** Texto para la persona; lo que no venga del servidor de raites se trata como falla de conexión. */
export const raiteErrorMessage = (error: unknown): string => {
  if (error instanceof ObjectionableContentError) return error.message;
  if (error instanceof RaiteError) return MESSAGES[error.status] ?? 'No se pudo. Inténtalo de nuevo.';
  return 'No se pudo. Revisa tu conexión e inténtalo de nuevo.';
};

export const firstName = (name: string): string => name.trim().split(/\s+/)[0];

export const seatsLabel = (free: number): string => {
  if (free <= 0) return 'Lleno';
  return free === 1 ? '1 lugar' : `${free} lugares`;
};
