import { describe, it, expect, jest } from '@jest/globals';

jest.mock('../../services/supabase/client', () => ({ supabase: {} }));

import { PlanError, type Plan } from '../../services/planService';
import {
  formatPlanStart, isOtherTimeZone, isPlanToday, planDayLabel, planDays, suggestedStart,
} from '../planDates';
import { activeOwnPlans, attendeesLabel, filterPlans, isChatClosed, planState, planTag, splitMyPlans } from '../planDetails';
import { planErrorMessage } from '../planMessages';

const TZ = 'America/Tijuana';
// 10 de enero de 2027, 6:30 p.m. en Tijuana; en UTC ya es día 11.
const NOW = Date.parse('2027-01-11T02:30:00Z');
const at = (iso: string) => new Date(iso).toISOString();

const plan = (extra: Partial<Plan> = {}): Plan => ({
  id: 'p1', organizer: { id: 'org', name: 'Sofía O.' }, campusId: 'c1', title: 'Tacos', category: 'food',
  place: 'Centro', startsAt: at('2027-01-11T04:00:00Z'), startsTz: TZ, details: '', capacity: 8, attendeeCount: 5,
  visibility: 'campus', status: 'active', myStatus: null, people: [], ...extra,
});

describe('fechas de planes', () => {
  it('nombra los días según la zona del plan, no en UTC', () => {
    expect(formatPlanStart(at('2027-01-11T04:00:00Z'), TZ, NOW)).toBe('Hoy, 8:00 p.m.');
    expect(formatPlanStart(at('2027-01-12T01:00:00Z'), TZ, NOW)).toBe('Mañana, 5:00 p.m.');
    expect(formatPlanStart(at('2027-01-09T15:00:00Z'), TZ, NOW)).toBe('Ayer, 7:00 a.m.');
    expect(planDayLabel('2027-01-17', TZ, NOW)).toBe('Dom 17 ene');
    expect(isPlanToday(at('2027-01-11T04:00:00Z'), TZ, NOW)).toBe(true);
    expect(isPlanToday(at('2027-01-11T08:30:00Z'), TZ, NOW)).toBe(false);
  });

  it('deja elegir de hoy a 14 días después', () => {
    const days = planDays(TZ, NOW);
    expect(days).toHaveLength(15);
    expect([days[0], days[14]]).toEqual(['2027-01-10', '2027-01-24']);
  });

  it('sugiere una hora en punto que no ha pasado, aunque caiga mañana', () => {
    expect(suggestedStart(TZ, NOW)).toEqual({ day: '2027-01-10', time: '20:00' });
    expect(suggestedStart(TZ, Date.parse('2027-01-11T06:40:00Z'))).toEqual({ day: '2027-01-11', time: '00:00' });
  });

  it('avisa si la hora no es la del teléfono', () => {
    expect(isOtherTimeZone(at('2027-01-11T04:00:00Z'), TZ, 'America/Mexico_City')).toBe(true);
    expect(isOtherTimeZone(at('2027-01-11T04:00:00Z'), TZ, 'America/Los_Angeles')).toBe(false);
  });
});

describe('estado de un plan', () => {
  it.each([
    [plan(), 'open', 'Quedan 3'],
    [plan({ attendeeCount: 7 }), 'open', 'Queda 1'],
    [plan({ attendeeCount: 8 }), 'full', 'Lleno'],
    [plan({ attendeeCount: 8, myStatus: 'going' }), 'going', 'Vas'],
    [plan({ myStatus: 'left' }), 'open', 'Quedan 3'],
    [plan({ myStatus: 'removed' }), 'removed', 'No disponible'],
    [plan({ organizer: { id: 'yo', name: 'Yo' }, myStatus: 'going' }), 'organizing', 'Lo armaste tú'],
    [plan({ myStatus: 'going', startsAt: at('2027-01-11T02:30:00Z') }), 'past', 'Terminó'],
    [plan({ myStatus: 'going', status: 'cancelled' }), 'cancelled', 'Cancelado'],
  ] as const)('%#: %s', (item, state, tag) => {
    expect(planState(item, 'yo', NOW)).toBe(state);
    expect(planTag(item, 'yo', NOW)).toBe(tag);
  });

  it('cierra el chat 24 horas después de la hora del plan', () => {
    const start = Date.parse(plan().startsAt);
    expect(isChatClosed(plan(), start + 86_399_999)).toBe(false);
    expect(isChatClosed(plan(), start + 86_400_000)).toBe(true);
  });

  it('cuenta en pasado cuando ya pasó', () => {
    expect(attendeesLabel(plan(), NOW)).toBe('5 van');
    expect(attendeesLabel(plan({ attendeeCount: 1 }), NOW)).toBe('1 va');
    expect(attendeesLabel(plan({ startsAt: at('2027-01-10T04:00:00Z') }), NOW)).toBe('5 fueron');
  });
});

describe('listas', () => {
  const past = plan({ id: 'pasado', startsAt: at('2027-01-09T04:00:00Z') });
  const older = plan({ id: 'viejo', startsAt: at('2027-01-02T04:00:00Z') });
  const soon = plan({ id: 'hoy' });
  const later = plan({ id: 'luego', startsAt: at('2027-01-13T04:00:00Z'), category: 'study' });

  it('combina Hoy con la categoría', () => {
    const ids = (today: boolean, category: 'food' | 'study' | null) =>
      filterPlans([soon, later], { today, category }, NOW).map((item) => item.id);
    expect(ids(false, null)).toEqual(['hoy', 'luego']);
    expect(ids(true, null)).toEqual(['hoy']);
    expect(ids(false, 'study')).toEqual(['luego']);
    expect(ids(true, 'study')).toEqual([]);
  });

  it('pone lo próximo primero y el historial del más reciente al más viejo', () => {
    const { upcoming, past: gone } = splitMyPlans([older, later, past, soon], NOW);
    expect(upcoming.map((item) => item.id)).toEqual(['hoy', 'luego']);
    expect(gone.map((item) => item.id)).toEqual(['pasado', 'viejo']);
  });

  it('al límite de 3 solo cuentan los que organizo, activos y por venir', () => {
    const mine = (extra: Partial<Plan>) => plan({ organizer: { id: 'yo', name: 'Yo' }, ...extra });
    expect(
      activeOwnPlans([mine({}), mine({ status: 'cancelled' }), mine({ startsAt: past.startsAt }), plan()], 'yo', NOW),
    ).toBe(1);
  });
});

it('explica el rechazo del servidor y trata lo demás como falla de conexión', () => {
  expect(planErrorMessage(new PlanError('full'))).toBe('Ya se llenó.');
  expect(planErrorMessage(new Error('fetch failed'))).toContain('Revisa tu conexión');
});
