const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_DAYS_AHEAD = 30;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre',
  'diciembre',
];

export type ZonedTime = { year: number; month: number; day: number; hour: number; minute: number };

// Los teléfonos viejos no conocen America/Ciudad_Juarez (es de 2022); Denver tiene la misma hora.
const knownZone = (zone: string): string => (zone === 'America/Ciudad_Juarez' ? 'America/Denver' : zone);

const formatInZone = (instant: Date, timeZone: string): string => {
  const options = {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true,
  } as const;
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: knownZone(timeZone) }).format(instant);
  } catch (error) {
    // El teléfono no conoce la zona: es mejor su propia hora que tirar la app.
    if (!(error instanceof RangeError)) throw error;
    return new Intl.DateTimeFormat('en-US', options).format(instant);
  }
};

/** Fecha y hora de un instante en la zona indicada, sin importar la del teléfono. */
export const toZoned = (instant: Date | string | number, timeZone: string): ZonedTime => {
  const text = formatInZone(new Date(instant), timeZone);
  const [month, day, year, hour, minute] = (text.match(/\d+/g) ?? []).map(Number);
  // Un iPhone en formato de 24 horas ignora `hour12` y no escribe AM ni PM.
  const twelveHours = /[ap]\.?\s?m/i.test(text);
  return { year, month, day, hour: twelveHours ? (hour % 12) + (/p/i.test(text) ? 12 : 0) : hour % 24, minute };
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** 'AAAA-MM-DD' */
export const dayKey = ({ year, month, day }: ZonedTime): string => `${year}-${pad(month)}-${pad(day)}`;

/** Instante que corresponde a un día ('AAAA-MM-DD') y hora ('HH:mm') en la zona indicada. */
export const fromZoned = (day: string, time: string, timeZone: string): Date => {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let instant = wanted;
  // Dos vueltas bastan aunque el cambio de horario caiga entre la primera estimación y la real.
  for (let i = 0; i < 2; i += 1) {
    const z = toZoned(instant, timeZone);
    instant += wanted - Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute);
  }
  return new Date(instant);
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** '2027-01-15' → «Vie 15 ene», o «Viernes 15 de enero» si es largo. */
export const formatDay = (day: string, long = false): string => {
  const date = new Date(`${day}T12:00:00Z`);
  const weekday = capitalize(WEEKDAYS[date.getUTCDay()]);
  const month = MONTHS[date.getUTCMonth()];
  return long
    ? `${weekday} ${date.getUTCDate()} de ${month}`
    : `${weekday.slice(0, 3)} ${date.getUTCDate()} ${month.slice(0, 3)}`;
};

/** '16:00' → «4:00 p.m.» */
export const formatTime = (time: string): string => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
};

export const formatDeparture = (departsAt: string, timeZone: string, long = false): string => {
  const zoned = toZoned(departsAt, timeZone);
  return `${formatDay(dayKey(zoned), long)}, ${formatTime(`${zoned.hour}:${pad(zoned.minute)}`)}`;
};

/** Días que se pueden elegir, desde hoy y hasta 30 después, en la zona indicada. */
export const departureDays = (timeZone: string, now = Date.now()): string[] => {
  const today = Date.parse(`${dayKey(toZoned(now, timeZone))}T12:00:00Z`);
  return Array.from({ length: MAX_DAYS_AHEAD + 1 }, (_, i) => new Date(today + i * DAY_MS).toISOString().slice(0, 10));
};

/** Horas que se pueden elegir, cada 15 minutos. */
export const DEPARTURE_TIMES: string[] = Array.from(
  { length: 96 },
  (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`,
);

/** `null` si la salida es válida; si no, qué corregir. */
export const departureError = (departure: Date, now = Date.now()): string | null => {
  if (departure.getTime() <= now) return 'Esa hora ya pasó.';
  if (departure.getTime() > now + MAX_DAYS_AHEAD * DAY_MS) return 'Elige una salida dentro de los próximos 30 días.';
  return null;
};

/** Zona del teléfono; el servidor solo acepta las de América. */
export const deviceTimeZone = (): string => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone?.startsWith('America/') ? knownZone(zone) : 'America/Tijuana';
};
