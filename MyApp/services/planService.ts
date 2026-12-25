import { supabase } from './supabase/client';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';

export type PlanCategory = 'food' | 'study' | 'sport' | 'party' | 'outing' | 'other';
export type PlanVisibility = 'campus' | 'friends';
export type AttendeeStatus = 'going' | 'left' | 'removed';

export interface PlanPerson {
  id: string;
  name: string;
  photo?: string;
}

export interface Plan {
  id: string;
  organizer: PlanPerson;
  campusId: string | null;
  title: string;
  category: PlanCategory;
  place: string;
  startsAt: string;
  startsTz: string;
  details: string;
  /** Cuenta a quien organiza, igual que `attendeeCount`. */
  capacity: number;
  attendeeCount: number;
  visibility: PlanVisibility;
  status: 'active' | 'cancelled';
  /** null si nunca he confirmado. Quien organiza siempre va. */
  myStatus: AttendeeStatus | null;
  /** Quienes van y me toca ver: todos si voy (menos los bloqueos); si no, solo mis amigos. */
  people: PlanPerson[];
}

/** Lo que se escribe al armar o editar un plan. */
export interface PlanInput {
  title: string;
  category: PlanCategory;
  place: string;
  startsAt: Date;
  startsTz: string;
  capacity: number;
  visibility: PlanVisibility;
  details: string;
}

/** Motivo por el que el servidor no hizo la operación. */
export type PlanFailure =
  | 'adult_required' | 'invalid_title' | 'invalid_category' | 'invalid_place' | 'invalid_details' | 'invalid_timezone'
  | 'past_time' | 'too_far' | 'invalid_capacity' | 'invalid_visibility' | 'campus_required' | 'too_many_active'
  | 'not_found' | 'cancelled' | 'started' | 'capacity_too_low' | 'already_going' | 'removed' | 'full'
  | 'blocked_attendee' | 'not_going' | 'organizer';

export class PlanError extends Error {
  constructor(readonly status: PlanFailure) {
    super(`Plan rechazado: ${status}`);
    this.name = 'PlanError';
  }
}

const PLAN_SELECT =
  'id, organizer_id, campus_id, title, category, place, starts_at, starts_tz, details, capacity, attendee_count, ' +
  'visibility, status, organizer:profiles!plans_organizer_id_fkey(name, photo_url), ' +
  'attendees:plan_attendees(user_id, status, joined_at, person:profiles!plan_attendees_user_id_fkey(name, photo_url))';
const LIST_LIMIT = 200;
const MINE_LIMIT = 50;

export type PersonRow = { name: string; photo_url: string | null } | null;
type PlanRow = {
  id: string;
  organizer_id: string;
  campus_id: string | null;
  title: string;
  category: PlanCategory;
  place: string;
  starts_at: string;
  starts_tz: string;
  details: string;
  capacity: number;
  attendee_count: number;
  visibility: PlanVisibility;
  status: 'active' | 'cancelled';
  organizer: PersonRow;
  attendees: { user_id: string; status: AttendeeStatus; joined_at: string; person: PersonRow }[];
};

export const toPerson = (id: string, row: PersonRow): PlanPerson => ({
  id,
  name: row?.name?.trim() || 'Usuario',
  photo: row?.photo_url ?? undefined,
});

const toPlan = (row: PlanRow, userId: string): Plan => {
  // Primero quien organiza, luego yo y después por orden de llegada.
  const rank = (id: string) => (id === row.organizer_id ? 0 : id === userId ? 1 : 2);
  const going = row.attendees
    .filter((attendee) => attendee.status === 'going')
    .sort((a, b) => rank(a.user_id) - rank(b.user_id) || Date.parse(a.joined_at) - Date.parse(b.joined_at));
  return {
    id: row.id,
    organizer: toPerson(row.organizer_id, row.organizer),
    campusId: row.campus_id,
    title: row.title,
    category: row.category,
    place: row.place,
    startsAt: row.starts_at,
    startsTz: row.starts_tz,
    details: row.details,
    capacity: row.capacity,
    attendeeCount: row.attendee_count,
    visibility: row.visibility,
    status: row.status,
    myStatus: row.attendees.find((attendee) => attendee.user_id === userId)?.status ?? null,
    people: going.map((attendee) => toPerson(attendee.user_id, attendee.person)),
  };
};

// Un admin también puede leer los planes con un reporte abierto: en su lista solo van los que le tocan como a cualquiera.
// Si quien organiza es mi amigo, la base me deja verlo entre quienes van.
const isForMe = (plan: Plan, campusId: string | null): boolean =>
  plan.myStatus === 'going' ||
  (plan.visibility === 'campus'
    ? plan.campusId === campusId
    : plan.people.some((person) => person.id === plan.organizer.id));

// Planes que aún no empiezan, por hora. Con `until`, solo los que empiezan antes de ese momento.
export const listUpcomingPlans = async (userId: string, campusId: string | null, until?: Date): Promise<Plan[]> => {
  let query = supabase
    .from('plans')
    .select(PLAN_SELECT)
    .eq('status', 'active')
    .gt('starts_at', new Date().toISOString());
  if (until) query = query.lt('starts_at', until.toISOString());
  const { data, error } = await query.order('starts_at', { ascending: true }).limit(LIST_LIMIT);
  if (error) throw error;
  return (data as unknown as PlanRow[])
    .map((row) => toPlan(row, userId))
    .filter((plan) => isForMe(plan, campusId));
};

// Los que organizo o a los que voy, con los que ya pasaron. Del más lejano al más viejo.
export const listMyPlans = async (userId: string): Promise<Plan[]> => {
  const { data, error } = await supabase
    .from('plans')
    .select(`${PLAN_SELECT}, mine:plan_attendees!inner(user_id)`)
    .eq('mine.user_id', userId)
    .eq('mine.status', 'going')
    .order('starts_at', { ascending: false })
    .limit(MINE_LIMIT);
  if (error) throw error;
  return (data as unknown as PlanRow[]).map((row) => toPlan(row, userId));
};

// null si el plan ya no existe o no me toca verlo.
export const getPlan = async (planId: string, userId: string): Promise<Plan | null> => {
  const { data, error } = await supabase.from('plans').select(PLAN_SELECT).eq('id', planId).maybeSingle();
  if (error) throw error;
  return data ? toPlan(data as unknown as PlanRow, userId) : null;
};

type RpcResult = { status: 'ok' | PlanFailure; id?: string };

const unwrap = ({ data, error }: { data: unknown; error: unknown }): RpcResult => {
  if (error) throw mapServerContentError(error);
  const result = data as RpcResult;
  if (result.status !== 'ok') throw new PlanError(result.status);
  return result;
};

const toArgs = (plan: PlanInput) => {
  [plan.title, plan.place, plan.details].forEach(assertCleanContent);
  return {
    p_title: plan.title,
    p_category: plan.category,
    p_place: plan.place,
    p_starts_at: plan.startsAt.toISOString(),
    p_starts_tz: plan.startsTz,
    p_capacity: plan.capacity,
    p_visibility: plan.visibility,
    p_details: plan.details,
  };
};

export const publishPlan = async (plan: PlanInput): Promise<string> =>
  unwrap(await supabase.rpc('publish_plan', toArgs(plan))).id as string;

export const updatePlan = async (planId: string, plan: PlanInput): Promise<void> => {
  unwrap(await supabase.rpc('update_plan', { p_plan_id: planId, ...toArgs(plan) }));
};

export const cancelPlan = async (planId: string): Promise<void> => {
  unwrap(await supabase.rpc('cancel_plan', { p_plan_id: planId }));
};

// Rechaza con `blocked_attendee` si va alguien que bloqueé; con `acceptBlocked` confirmo de todos modos.
export const joinPlan = async (planId: string, acceptBlocked = false): Promise<void> => {
  unwrap(await supabase.rpc('join_plan', { p_plan_id: planId, p_accept_blocked: acceptBlocked }));
};

export const leavePlan = async (planId: string): Promise<void> => {
  unwrap(await supabase.rpc('leave_plan', { p_plan_id: planId }));
};

export const removeAttendee = async (planId: string, personId: string): Promise<void> => {
  unwrap(await supabase.rpc('remove_attendee', { p_plan_id: planId, p_user_id: personId }));
};

// Solo un admin puede (RLS). Al borrar un plan que no ha pasado, un trigger avisa a quienes iban.
export const deletePlan = async (planId: string): Promise<void> => {
  const { error } = await supabase.from('plans').delete().eq('id', planId);
  if (error) throw error;
};

export const deletePlanMessage = async (messageId: string): Promise<void> => {
  const { error } = await supabase.from('plan_messages').delete().eq('id', messageId);
  if (error) throw error;
};
