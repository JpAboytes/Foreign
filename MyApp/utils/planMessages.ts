import { ObjectionableContentError } from './contentFilter';
import { PlanError, type PlanFailure } from '../services/planService';

const MESSAGES: Record<PlanFailure, string> = {
  adult_required: 'Para armar o sumarte a planes confirma que tienes 18 años o más.',
  invalid_title: 'Escribe qué se arma, en máximo 80 letras.',
  invalid_category: 'Elige una categoría.',
  invalid_place: 'Escribe dónde se van a ver.',
  invalid_details: 'Los detalles pueden tener hasta 500 letras.',
  invalid_timezone: 'No reconocemos la zona horaria de tu teléfono.',
  past_time: 'Esa hora ya pasó. Elige una más tarde.',
  too_far: 'Elige un día dentro de los próximos 14.',
  invalid_capacity: 'El cupo va de 2 a 30 personas.',
  invalid_visibility: 'Elige quién ve el plan.',
  campus_required: 'Para abrirlo a tu campus, primero elige tu campus en tu perfil.',
  too_many_active: 'Ya tienes 3 planes activos. Para armar otro, espera a que pase uno o cancela alguno.',
  invalid_photo: 'No pudimos usar esa foto. Elige otra o quítala.',
  not_found: 'Este plan ya no está disponible.',
  cancelled: 'Este plan se canceló.',
  started: 'Este plan ya empezó.',
  capacity_too_low: 'Ya van más personas que ese cupo.',
  already_going: 'Ya vas a este plan.',
  removed: 'Ya no puedes sumarte a este plan.',
  full: 'Ya se llenó.',
  blocked_attendee: 'Va alguien que bloqueaste.',
  not_going: 'Esa persona ya no va a este plan.',
  organizer: 'Tú armaste este plan. Si ya no va a pasar, cancélalo.',
};

/** Texto para la persona; lo que no venga del servidor de planes se trata como falla de conexión. */
export const planErrorMessage = (error: unknown): string => {
  if (error instanceof ObjectionableContentError) return error.message;
  if (error instanceof PlanError) return MESSAGES[error.status] ?? 'No se pudo. Inténtalo de nuevo.';
  return 'No se pudo. Revisa tu conexión e inténtalo de nuevo.';
};

/** Rechazos que ya explica la pantalla: no son fallas que haya que reportar. */
export const isExpectedPlanError = (error: unknown): boolean =>
  error instanceof PlanError || error instanceof ObjectionableContentError;
