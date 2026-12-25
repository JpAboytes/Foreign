import type { Plan, PlanCategory } from '../services/planService';
import { isPlanToday } from './planDates';

export const PLAN_CATEGORIES: readonly { value: PlanCategory; label: string }[] = [
  { value: 'food', label: 'Comida' },
  { value: 'study', label: 'Estudio' },
  { value: 'sport', label: 'Deporte' },
  { value: 'party', label: 'Fiesta' },
  { value: 'outing', label: 'Salida' },
  { value: 'other', label: 'Otro' },
];

export const categoryLabel = (category: PlanCategory): string =>
  PLAN_CATEGORIES.find((option) => option.value === category)?.label ?? 'Otro';

export const MAX_ACTIVE_PLANS = 3;

/** En qué punto está el plan para quien lo ve. */
export type PlanState = 'cancelled' | 'past' | 'organizing' | 'going' | 'removed' | 'full' | 'open';

export const hasStarted = (plan: Pick<Plan, 'startsAt'>, now = Date.now()): boolean => Date.parse(plan.startsAt) <= now;

export const planState = (plan: Plan, userId: string | null | undefined, now = Date.now()): PlanState => {
  if (plan.status === 'cancelled') return 'cancelled';
  if (hasStarted(plan, now)) return 'past';
  if (plan.organizer.id === userId) return 'organizing';
  if (plan.myStatus === 'going') return 'going';
  if (plan.myStatus === 'removed') return 'removed';
  return plan.attendeeCount >= plan.capacity ? 'full' : 'open';
};

const CHAT_OPEN_MS = 24 * 60 * 60 * 1000;

/** Pasadas 24 horas de la hora del plan, el chat solo se puede leer. */
export const isChatClosed = (plan: Pick<Plan, 'startsAt'>, now = Date.now()): boolean =>
  Date.parse(plan.startsAt) + CHAT_OPEN_MS <= now;

const freePlaces = (plan: Plan): number => Math.max(plan.capacity - plan.attendeeCount, 0);

/** Etiqueta corta de la tarjeta. */
export const planTag = (plan: Plan, userId: string | null | undefined, now = Date.now()): string => {
  const free = freePlaces(plan);
  switch (planState(plan, userId, now)) {
    case 'cancelled': return 'Cancelado';
    case 'past': return 'Terminó';
    case 'organizing': return 'Lo armaste tú';
    case 'going': return 'Vas';
    case 'removed': return 'No disponible';
    case 'full': return 'Lleno';
    default: return free === 1 ? 'Queda 1' : `Quedan ${free}`;
  }
};

export const placesLabel = (plan: Plan): string => {
  const free = freePlaces(plan);
  if (free === 0) return 'Sin lugares';
  return free === 1 ? 'Queda 1 lugar' : `Quedan ${free} lugares`;
};

/** «5 van», o «4 fueron» si ya pasó. */
export const attendeesLabel = (plan: Plan, now = Date.now()): string => {
  const count = plan.attendeeCount;
  if (plan.status === 'active' && hasStarted(plan, now)) return count === 1 ? '1 fue' : `${count} fueron`;
  return count === 1 ? '1 va' : `${count} van`;
};

/** Planes que cuentan para el límite de 3: los que organizo y aún no empiezan. */
export const activeOwnPlans = (plans: Plan[], userId: string | null | undefined, now = Date.now()): number =>
  plans.filter((plan) => planState(plan, userId, now) === 'organizing').length;

export const filterPlans = (
  plans: Plan[],
  { today, category }: { today: boolean; category: PlanCategory | null },
  now = Date.now(),
): Plan[] =>
  plans.filter(
    (plan) =>
      (!category || plan.category === category) && (!today || isPlanToday(plan.startsAt, plan.startsTz, now)),
  );

/** «Mis planes»: primero lo que viene, del más cercano al más lejano; después lo que ya pasó, del más reciente. */
export const splitMyPlans = (plans: Plan[], now = Date.now()): { upcoming: Plan[]; past: Plan[] } => {
  const newestFirst = [...plans].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return {
    upcoming: newestFirst.filter((plan) => !hasStarted(plan, now)).reverse(),
    past: newestFirst.filter((plan) => hasStarted(plan, now)),
  };
};
