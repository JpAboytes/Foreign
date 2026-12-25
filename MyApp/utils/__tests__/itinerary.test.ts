import { describe, it, expect } from '@jest/globals';
import { groupByDay, longDate, mergePosts, postStamp, suggestionTitle } from '../itinerary';

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
const post = (id: string, createdAt: string, university?: string): any => ({ id, createdAt, user: { university } });

describe('itinerario del inicio', () => {
  it('junta listas sin repetir y de la más nueva a la más vieja', () => {
    const merged = mergePosts([post('a', at(21, 9)), post('b', at(23, 9))], [post('b', at(23, 9)), post('c', at(22, 9))]);
    expect(merged.map((p) => p.id)).toEqual(['b', 'c', 'a']);
  });

  it('agrupa por día y cuenta las postales', () => {
    const now = new Date(2026, 11, 23, 20).getTime();
    const days = groupByDay([post('a', at(23, 19)), post('b', at(23, 1)), post('c', at(22, 23)), post('d', at(3, 9))], now);
    expect(days.map((d) => d.title)).toEqual(['Hoy, 2 postales', 'Ayer, 1 postal', '3 dic, 1 postal']);
    expect(days[0].posts.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('el sello lleva siglas y fecha, o solo la fecha si la uni no cabe', () => {
    expect(postStamp(post('a', at(23, 9), 'CETYS'))).toEqual({ title: 'CETYS', detail: '23 dic' });
    expect(postStamp(post('a', at(23, 9), 'Universidad de Sonora'))).toEqual({ title: '23 dic' });
    expect(postStamp(post('a', at(23, 9)))).toEqual({ title: '23 dic' });
  });

  it('escribe la fecha del encabezado', () => {
    expect(longDate(new Date(2026, 11, 23, 12).getTime())).toBe('Miércoles 23 de diciembre');
  });

  it('dice por qué se sugiere a la persona', () => {
    const person: any = { sameState: false, sameCampus: false };
    expect(suggestionTitle({ ...person, sameState: true, sameCampus: true })).toBe('Alguien de tu tierra');
    expect(suggestionTitle({ ...person, sameCampus: true })).toBe('Alguien de tu campus');
    expect(suggestionTitle(person)).toBe('Alguien con tus gustos');
  });
});
