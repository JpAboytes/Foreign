import { describe, it, expect } from '@jest/globals';
import { placeCode } from '../placeCodes';

describe('placeCode', () => {
  it('reconoce estados y ciudades sin importar acentos ni mayúsculas', () => {
    expect(placeCode('Sonora')).toBe('SON');
    expect(placeCode(' mexicali ')).toBe('MXL');
    expect(placeCode('CULIACAN')).toBe('CUL');
  });

  it('devuelve null si no conoce el lugar', () => {
    expect(placeCode('Extranjero')).toBeNull();
    expect(placeCode('')).toBeNull();
  });
});
