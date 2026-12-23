import { describe, it, expect } from '@jest/globals';
import { ORIGIN_STATES, formatOrigin, matchesSearch } from '../profileOptions';

declare const __dirname: string;
const fs = require('fs');
const path = require('path');

describe('profileOptions', () => {
  it('la lista de estados es la misma que acepta la base', () => {
    const sql: string = fs.readFileSync(
      path.resolve(__dirname, '../../../supabase/migrations/20261223000028_comunidad_dia_uno.sql'),
      'utf8'
    );
    const array = sql.match(/p_state = any \(array\[([\s\S]*?)\]\)/)![1];
    expect([...array.matchAll(/'([^']+)'/g)].map((match) => match[1])).toEqual(ORIGIN_STATES);
  });

  it('busca sin acentos, sin mayúsculas y por varias palabras', () => {
    expect(matchesSearch('Tecnológico de Monterrey ITESM Nuevo León', 'nuevo leon')).toBe(true);
    expect(matchesSearch('CETYS, Mexicali Baja California', 'mexicali cetys')).toBe(true);
    expect(matchesSearch('CETYS, Mexicali', 'unam')).toBe(false);
    expect(matchesSearch('CETYS', '  ')).toBe(true);
  });

  it('formatOrigin une ciudad y estado sin repetirlos', () => {
    expect(formatOrigin({ origin: 'Hermosillo', originState: 'Sonora' })).toBe('Hermosillo, Sonora');
    expect(formatOrigin({ origin: 'sonora', originState: 'Sonora' })).toBe('Sonora');
    expect(formatOrigin({ origin: 'Bogotá' })).toBe('Bogotá');
    expect(formatOrigin({})).toBe('');
  });
});
