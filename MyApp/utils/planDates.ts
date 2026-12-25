import { dayKey, departureDays, deviceTimeZone, formatDay, formatTime, toZoned } from './raiteDates';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_PLAN_DAYS_AHEAD = 14;

const pad = (value: number): string => String(value).padStart(2, '0');

/** Día ('AAAA-MM-DD') y hora ('HH:mm') de un instante en la zona indicada. */
export const zonedParts = (instant: string | number | Date, timeZone: string): { day: string; time: string } => {
  const zoned = toZoned(instant, timeZone);
  return { day: dayKey(zoned), time: `${pad(zoned.hour)}:${pad(zoned.minute)}` };
};

/** Días que se pueden elegir: hoy y hasta 14 después, en la zona indicada. */
export const planDays = (timeZone: string, now = Date.now()): string[] =>
  departureDays(timeZone, now).slice(0, MAX_PLAN_DAYS_AHEAD + 1);

/** «Hoy», «Mañana», «Ayer» o «Vie 15 ene». */
export const planDayLabel = (day: string, timeZone: string, now = Date.now()): string => {
  const today = Date.parse(`${zonedParts(now, timeZone).day}T12:00:00Z`);
  const distance = Math.round((Date.parse(`${day}T12:00:00Z`) - today) / DAY_MS);
  return { [-1]: 'Ayer', 0: 'Hoy', 1: 'Mañana' }[distance] ?? formatDay(day);
};

/** «Hoy, 8:00 p.m.», en la hora del lugar del plan. */
export const formatPlanStart = (startsAt: string, timeZone: string, now = Date.now()): string => {
  const { day, time } = zonedParts(startsAt, timeZone);
  return `${planDayLabel(day, timeZone, now)}, ${formatTime(time)}`;
};

export const isPlanToday = (startsAt: string, timeZone: string, now = Date.now()): boolean =>
  zonedParts(startsAt, timeZone).day === zonedParts(now, timeZone).day;

/** ¿La hora que se muestra no es la del teléfono? */
export const isOtherTimeZone = (startsAt: string, timeZone: string, phone = deviceTimeZone()): boolean => {
  const there = zonedParts(startsAt, timeZone);
  const here = zonedParts(startsAt, phone);
  return there.day !== here.day || there.time !== here.time;
};

/** Hora con la que abre el formulario: la siguiente hora en punto con al menos una de anticipación. */
export const suggestedStart = (timeZone: string, now = Date.now()): { day: string; time: string } => {
  const { day, time } = zonedParts(now + 2 * 60 * 60 * 1000, timeZone);
  return { day, time: `${time.slice(0, 2)}:00` };
};
