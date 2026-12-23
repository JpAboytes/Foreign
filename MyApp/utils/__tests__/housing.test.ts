import { describe, it, expect } from '@jest/globals';
import {
  contactDraft,
  countsAsActive,
  describeListingState,
  formatAvailability,
  formatPrice,
  fromDateOnly,
  isListingAvailable,
  joinLabels,
  toDateOnly,
  validateListing,
} from '../housing';

const now = new Date(2026, 11, 23, 20, 0);
const inDays = (days: number) => new Date(now.getTime() + days * 86400000).toISOString();
const state = { status: 'active' as const, expiresAt: inDays(30), isHidden: false };

describe('fechas', () => {
  it('usa el día local, también de noche', () => {
    expect(toDateOnly(new Date(2026, 11, 23, 23, 59))).toBe('2026-12-23');
    expect(toDateOnly(fromDateOnly('2027-01-05'))).toBe('2027-01-05');
  });
  it('dice desde cuándo está disponible', () => {
    expect(formatAvailability('2026-12-31', now)).toBe('Desde el 31 de diciembre');
    expect(formatAvailability('2027-01-10', now)).toBe('Desde el 10 de enero de 2027');
    expect(formatAvailability('2026-12-23', now)).toBe('Disponible ya');
  });
});

describe('textos', () => {
  it('da formato al precio según el tipo', () => {
    expect(formatPrice('room', 4500)).toBe('$4,500 al mes');
    expect(formatPrice('seeking', 200000)).toBe('Hasta $200,000 al mes');
    expect(formatPrice('whole_place', 900)).toBe('$900 al mes');
  });
  it('une etiquetas en una frase', () => {
    expect(joinLabels([])).toBe('');
    expect(joinLabels(['Ruido'])).toBe('Ruido');
    expect(joinLabels(['Horario', 'Limpieza', 'Fumar'])).toBe('Horario, limpieza y fumar');
    expect(joinLabels(['Agua', 'Luz', 'Internet'])).toBe('Agua, luz e internet');
  });
  it('escribe el borrador del chat', () => {
    expect(contactDraft('Otay')).toBe('Hola, vi tu publicación en Otay. ¿Sigue disponible?');
  });
});

describe('estado del anuncio', () => {
  it('solo está disponible si está activo, vigente y visible', () => {
    expect(isListingAvailable(state, now)).toBe(true);
    expect(isListingAvailable({ ...state, status: 'paused' }, now)).toBe(false);
    expect(isListingAvailable({ ...state, status: 'taken' }, now)).toBe(false);
    expect(isListingAvailable({ ...state, isHidden: true }, now)).toBe(false);
    expect(isListingAvailable({ ...state, expiresAt: inDays(-1) }, now)).toBe(false);
  });
  it('un anuncio oculto sí cuenta para el máximo de 3', () => {
    expect(countsAsActive({ ...state, isHidden: true }, now)).toBe(true);
    expect(countsAsActive({ ...state, expiresAt: inDays(-1) }, now)).toBe(false);
  });
  it('lo describe para su dueño', () => {
    expect(describeListingState(state, now)).toBe('Activa, vence en 30 días');
    expect(describeListingState({ ...state, expiresAt: inDays(0.5) }, now)).toBe('Activa, vence en 1 día');
    expect(describeListingState({ ...state, expiresAt: inDays(-1) }, now)).toBe('Vencida');
    expect(describeListingState({ ...state, status: 'paused' }, now)).toBe('Pausada');
    expect(describeListingState({ ...state, status: 'taken', expiresAt: inDays(-1) }, now)).toBe('Ocupada');
    expect(describeListingState({ ...state, isHidden: true }, now)).toBe('Oculta por reportes');
  });
});

describe('validateListing', () => {
  const valid = { zone: 'Otay', priceMxn: 4500, availableFrom: '2027-01-10' };
  it('acepta un anuncio completo', () => expect(validateListing(valid)).toEqual({}));
  it('dice qué falta', () => {
    expect(Object.keys(validateListing({ zone: '  ', priceMxn: null, availableFrom: null }))).toEqual([
      'zone', 'priceMxn', 'availableFrom',
    ]);
  });
  it('respeta los límites de la base', () => {
    expect(validateListing({ ...valid, zone: 'a' })).toHaveProperty('zone');
    expect(validateListing({ ...valid, zone: 'a'.repeat(81) })).toHaveProperty('zone');
    for (const priceMxn of [0, 200001, 10.5, NaN]) {
      expect(validateListing({ ...valid, priceMxn })).toHaveProperty('priceMxn');
    }
  });
});
