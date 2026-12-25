import { describe, it, expect } from '@jest/globals';
import { clockTime, dayLabel, endsGroup, listTime, startsDay } from '../chatTime';

const at = (day: number, hour = 12, minute = 0, month = 11, year = 2026) =>
  new Date(year, month, day, hour, minute).getTime();

describe('chatTime', () => {
  it('escribe la hora en 12 horas', () => {
    expect(clockTime(at(23, 0, 5))).toBe('12:05 a.m.');
    expect(clockTime(at(23, 12, 0))).toBe('12:00 p.m.');
    expect(clockTime(at(23, 13, 20))).toBe('1:20 p.m.');
  });

  it('nombra el día según qué tan lejos está', () => {
    const now = at(23, 0, 30);
    expect(dayLabel(at(23, 0, 1), now)).toBe('Hoy');
    expect(dayLabel(at(22, 23, 59), now)).toBe('Ayer');
    expect(dayLabel(at(12), now)).toBe('12 dic');
    expect(dayLabel(at(12, 12, 0, 11, 2025), now)).toBe('12 dic 2025');
  });

  it('en una lista da la hora si es de hoy y si no, el día', () => {
    const now = new Date(2026, 11, 23, 18, 0).getTime();
    expect(listTime(new Date(2026, 11, 23, 9, 5).getTime(), now)).toBe('9:05 a.m.');
    expect(listTime(new Date(2026, 11, 22, 23, 50).getTime(), now)).toBe('Ayer');
  });

  it('agrupa mensajes seguidos de la misma persona', () => {
    const first = { from: 'a', timestamp: at(23, 13, 20) };
    expect(endsGroup(first, { from: 'a', timestamp: at(23, 13, 22) })).toBe(false);
    expect(endsGroup(first, { from: 'b', timestamp: at(23, 13, 22) })).toBe(true);
    expect(endsGroup(first, { from: 'a', timestamp: at(23, 13, 40) })).toBe(true);
    expect(endsGroup(first, undefined)).toBe(true);
  });

  it('separa por día aunque pasen pocos minutos', () => {
    const night = { from: 'a', timestamp: at(22, 23, 59) };
    const midnight = { from: 'a', timestamp: at(23, 0, 1) };
    expect(startsDay(undefined, night)).toBe(true);
    expect(startsDay(night, midnight)).toBe(true);
    expect(endsGroup(night, midnight)).toBe(true);
  });
});
