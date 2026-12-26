import { describe, it, expect } from '@jest/globals';
import {
  cleanDomain, countWithoutCampus, groupRequests, mergeCampusChoices, parseCoordinates, universityKey, waitingTime,
  type UniversityRequest,
} from '../universityRequests';

let next = 0;
const request = (over: Partial<UniversityRequest> = {}): UniversityRequest => ({
  id: `r${++next}`,
  name: 'Universidad Costa Azul',
  campus: 'Ensenada',
  city: 'Ensenada',
  state: 'Baja California',
  domain: 'ucostaazul.mx',
  createdAt: '2026-12-25T10:00:00Z',
  hasCampus: false,
  ...over,
});

describe('groupRequests', () => {
  it('junta las del mismo dominio, sin importar cómo escribieron el nombre', () => {
    const [group, ...others] = groupRequests([
      request({ id: 'a' }),
      request({ id: 'b', name: 'universidad costa azúl', campus: 'ENSENADA' }),
      request({ id: 'c', name: 'U. Costa Azul' }),
      request({ id: 'd', campus: 'Rosarito', city: 'Playas de Rosarito' }),
    ]);
    expect(others).toEqual([]);
    expect(group!.name).toBe('Universidad Costa Azul');
    expect(group!.names).toEqual([
      { label: 'Universidad Costa Azul, Ensenada', count: 2 },
      { label: 'U. Costa Azul, Ensenada', count: 1 },
      { label: 'Universidad Costa Azul, Rosarito', count: 1 },
    ]);
    expect(group!.campuses.map(({ campus, city, requests }) => [campus, city, requests.map((r) => r.id)])).toEqual([
      ['Ensenada', 'Ensenada', ['a', 'b', 'c']],
      ['Rosarito', 'Playas de Rosarito', ['d']],
    ]);
  });

  it('un subdominio es otro grupo y las que no traen correo van solas', () => {
    const groups = groupRequests([
      request({ domain: 'ipn.mx' }),
      request({ domain: 'alumno.ipn.mx' }),
      request({ domain: null }),
      request({ domain: null }),
    ]);
    expect(groups.map((g) => g.domain)).toEqual(['ipn.mx', 'alumno.ipn.mx', null, null]);
  });

  it('va de la más antigua a la más nueva', () => {
    const groups = groupRequests([
      request({ domain: 'nueva.mx', createdAt: '2026-12-25T10:00:00Z' }),
      request({ domain: 'vieja.mx', createdAt: '2026-12-25T09:00:00Z' }),
      request({ domain: 'nueva.mx', createdAt: '2026-12-25T11:00:00Z' }),
    ]);
    expect(groups.map((g) => [g.domain, g.since])).toEqual([
      ['vieja.mx', '2026-12-25T09:00:00Z'],
      ['nueva.mx', '2026-12-25T10:00:00Z'],
    ]);
  });
});

it('universityKey ignora mayúsculas, acentos, espacios y signos', () => {
  expect(universityKey('U.P. Colimá')).toBe(universityKey('up colima'));
});

describe('waitingTime', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  it.each([
    ['2026-12-25T11:30:00Z', 'Hace un momento', false],
    ['2026-12-25T07:00:00Z', 'Hace 5 h', false],
    ['2026-12-24T12:00:00Z', 'Hace 1 día', false],
    ['2026-12-23T12:00:00Z', 'Hace 2 días', true],
  ])('%s', (since, label, late) => {
    expect(waitingTime(since, now)).toEqual({ label, late });
  });
});

describe('parseCoordinates', () => {
  it.each(['31.8650, -116.6210', '(31.8650, -116.6210)', ' 31.8650 -116.6210 '])('acepta %s', (text) => {
    expect(parseCoordinates(text)).toEqual({ latitude: 31.865, longitude: -116.621 });
  });
  it.each(['', '31.8650', 'Ensenada', '91, 10', '20, 181', '31.8650, -116.6210, 5'])('rechaza «%s»', (text) => {
    expect(parseCoordinates(text)).toBeNull();
  });
});

describe('cleanDomain', () => {
  it.each([
    ['@IPN.mx', 'ipn.mx'],
    ['ana@alumno.ipn.mx', 'alumno.ipn.mx'],
    ['www.ipn.mx', 'ipn.mx'],
    ['https://www.ipn.mx/alumnos', 'ipn.mx'],
  ])('%s', (text, domain) => expect(cleanDomain(text)).toBe(domain));
  it.each(['ipn', 'ipn .mx', '-ipn.mx', 'ipn..mx', ''])('rechaza «%s»', (text) => expect(cleanDomain(text)).toBeNull());
});

describe('campus al resolver', () => {
  const [group] = groupRequests([
    request({ id: 'a' }),
    request({ id: 'b', campus: 'Rosarito' }),
    request({ id: 'c', campus: 'Rosarito', hasCampus: true }),
  ]);
  const ensenada = { campus: 'Ensenada', request_ids: ['a'] };

  it('cuenta a quien se queda sin campus, no a quien ya tenía uno', () => {
    expect(countWithoutCampus(group!, [ensenada])).toBe(1);
  });
  it('no cuenta a quien el servidor le asigna el del mismo nombre', () => {
    expect(countWithoutCampus(group!, [ensenada], ['ROSARITO'])).toBe(0);
  });
  it('dos campus pedidos que quedan en el mismo se mandan una vez', () => {
    expect(mergeCampusChoices([ensenada, { campus: 'ensenada', request_ids: ['b'] }])).toEqual([
      { campus: 'Ensenada', request_ids: ['a', 'b'] },
    ]);
  });
});
