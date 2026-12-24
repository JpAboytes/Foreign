import { describe, it, expect } from '@jest/globals';
import {
  contactDraft,
  countsAsActive,
  describeListingState,
  formatAvailability,
  formatPrice,
  isListingAvailable,
  joinLabels,
  listingActions,
  sortByMatch,
  validateListing,
} from '../housing';
import { daysInMonth, fromDateOnly, monthOptions, toDateOnly, withMonth } from '../dateOnly';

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
    expect(formatAvailability('2027-01-10', now)).toBe('Desde el 10 de enero');
    expect(formatAvailability('2027-12-10', now)).toBe('Desde el 10 de diciembre de 2027');
    expect(formatAvailability('2026-12-23', now)).toBe('Disponible ya');
  });
});

describe('elegir mes y día', () => {
  it('ofrece este mes y los 11 siguientes, y conserva uno anterior ya guardado', () => {
    const months = monthOptions(null, now);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ value: '2026-12', label: 'diciembre de 2026' });
    expect(months[11].value).toBe('2027-11');
    expect(monthOptions('2026-10-05', now)[0].value).toBe('2026-10');
  });
  it('al cambiar de mes el día siempre existe', () => {
    expect(daysInMonth('2028-02')).toBe(29);
    expect(withMonth('2027-01-31', '2027-02', now)).toBe('2027-02-28');
    expect(withMonth(null, '2026-12', now)).toBe('2026-12-23');
    expect(withMonth(null, '2027-01', now)).toBe('2027-01-01');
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
    expect(contactDraft('room', 'Otay')).toBe('Hola, vi tu publicación en Otay. ¿Sigue disponible?');
    expect(contactDraft('seeking', 'Otay')).toBe('Hola, vi tu publicación en Otay. ¿Sigues buscando?');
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

describe('listingActions', () => {
  it('ofrece renovar solo cerca de vencer o ya vencida', () => {
    expect(listingActions(state, now)).toEqual(['edit', 'pause', 'take', 'delete']);
    expect(listingActions({ ...state, expiresAt: inDays(2) }, now)[0]).toBe('renew');
    expect(listingActions({ ...state, expiresAt: inDays(-1), status: 'paused' }, now)).toEqual(['renew', 'edit', 'delete']);
  });
  it('una pausada se activa, una ocupada se vuelve a publicar y una oculta no se puede renovar', () => {
    expect(listingActions({ ...state, status: 'paused' }, now)[0]).toBe('activate');
    expect(listingActions({ ...state, status: 'taken' }, now)).toEqual(['republish', 'delete']);
    expect(listingActions({ ...state, isHidden: true, expiresAt: inDays(-1) }, now)).toEqual(['edit', 'delete']);
  });
});

it('ordena por compatibilidad sin perder el orden por fecha', () => {
  const levels: Record<string, any> = { b: 'low', c: 'high', d: 'medium', e: 'high' };
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  expect(sortByMatch(items, (id) => levels[id]).map((i) => i.id)).toEqual(['c', 'e', 'd', 'b', 'a']);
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
