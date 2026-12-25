import { describe, it, expect, jest } from '@jest/globals';

jest.mock('../../services/supabase/client', () => ({ supabase: {} }));

import type { RaiteTrip } from '../../services/raiteTripService';
import { filterRaites, myRaiteLabel } from '../raiteLists';
import { raiteState, tripSummary } from '../raiteDetails';
import { departureDays, departureError, formatDeparture, fromZoned, toZoned } from '../raiteDates';
import { isHometown, placeTimeZone } from '../raitePlaces';

const NOW = Date.parse('2027-01-10T18:00:00Z');
const trip = (extra: Partial<RaiteTrip> = {}): RaiteTrip => ({
  id: 'r1',
  driver: { id: 'd1', name: 'Diego R.' },
  origin: 'Mexicali',
  destination: 'Hermosillo',
  departsAt: '2027-01-16T00:00:00Z',
  departureTz: 'America/Tijuana',
  seats: 3,
  seatsTaken: 0,
  notes: '',
  status: 'active',
  university: 'CETYS',
  ...extra,
});

describe('fechas de raites', () => {
  it('muestra la hora del lugar de salida, no la del teléfono ni UTC', () => {
    expect(formatDeparture('2027-01-16T00:00:00Z', 'America/Tijuana')).toBe('Vie 15 ene, 4:00 p.m.');
    expect(formatDeparture('2027-01-16T00:00:00Z', 'America/Hermosillo', true)).toBe('Viernes 15 de enero, 5:00 p.m.');
  });

  it('distingue medianoche y mediodía', () => {
    expect(toZoned('2027-01-15T08:00:00Z', 'America/Tijuana').hour).toBe(0);
    expect(toZoned('2027-01-15T20:00:00Z', 'America/Tijuana').hour).toBe(12);
  });

  it('convierte la hora elegida a un instante, también alrededor del cambio de horario', () => {
    expect(fromZoned('2027-01-15', '16:00', 'America/Tijuana').toISOString()).toBe('2027-01-16T00:00:00.000Z');
    // Tijuana adelanta el reloj el 14 de marzo de 2027 a las 2:00.
    expect(fromZoned('2027-03-14', '01:30', 'America/Tijuana').toISOString()).toBe('2027-03-14T09:30:00.000Z');
    expect(fromZoned('2027-03-14', '03:30', 'America/Tijuana').toISOString()).toBe('2027-03-14T10:30:00.000Z');
  });

  it('ofrece de hoy a 30 días según la zona', () => {
    // En Tijuana todavía es 9 de enero.
    const days = departureDays('America/Tijuana', Date.parse('2027-01-10T05:00:00Z'));
    expect(days).toHaveLength(31);
    expect([days[0], days[30]]).toEqual(['2027-01-09', '2027-02-08']);
  });

  it('rechaza salidas pasadas o a más de 30 días', () => {
    expect(departureError(new Date(NOW - 1), NOW)).toBe('Esa hora ya pasó.');
    expect(departureError(new Date(NOW + 60_000), NOW)).toBeNull();
    expect(departureError(new Date(NOW + 31 * 86_400_000), NOW)).toContain('30 días');
  });
});

describe('lugares', () => {
  it('conoce la zona de ciudades y estados sin importar acentos', () => {
    expect(placeTimeZone('mexicali')).toBe('America/Tijuana');
    expect(placeTimeZone('Ciudad Obregon')).toBe('America/Hermosillo');
    expect(placeTimeZone('Hermosillo, Sonora')).toBe('America/Hermosillo');
    expect(placeTimeZone('Ciudad Juárez')).toBe('America/Denver');
    expect(placeTimeZone('Jalisco')).toBe('America/Mexico_City');
    expect(placeTimeZone('Mi casa')).toBeNull();
    expect(placeTimeZone('Cd. Obregón')).toBe('America/Hermosillo');
    expect(placeTimeZone('Mexicali centro')).toBe('America/Tijuana');
    expect(placeTimeZone('Nogales Veracruz')).toBe('America/Mexico_City');
    expect(placeTimeZone('Loreto Baja California Sur')).toBe('America/Mazatlan');
    expect(placeTimeZone('San Luis Potosí centro')).toBe('America/Mexico_City');
    expect(placeTimeZone('San Felipe')).toBe('America/Tijuana');
    expect(placeTimeZone('Cancún')).toBe('America/Cancun');
    expect(placeTimeZone('Reynosa')).toBe('America/Matamoros');
  });

  it('el estado escrito manda sobre la ciudad, y una colonia con nombre de estado no', () => {
    expect(placeTimeZone('Mexicali colonia Hidalgo')).toBe('America/Tijuana');
    expect(placeTimeZone('Mexicali Col. Sonora')).toBe('America/Tijuana');
    expect(placeTimeZone('Guerrero Negro')).toBe('America/Mazatlan');
    expect(placeTimeZone('San Felipe, Guanajuato')).toBe('America/Mexico_City');
    expect(placeTimeZone('San Felipe, Gto.')).toBe('America/Mexico_City');
    expect(placeTimeZone('San Felipe, B.C.')).toBe('America/Tijuana');
    expect(placeTimeZone('Nogales, Veracruz')).toBe('America/Mexico_City');
    expect(placeTimeZone('La Paz, Estado de México')).toBe('America/Mexico_City');
    expect(placeTimeZone('Ciudad Juárez, Chihuahua')).toBe('America/Denver');
    expect(placeTimeZone('Centro, Mexicali')).toBe('America/Tijuana');
  });

  it('reconoce un raite a la tierra de la persona', () => {
    expect(isHometown('Hermosillo', 'Sonora')).toBe(true);
    expect(isHometown('hermosillo', 'Hermosillo, Sonora')).toBe(true);
    expect(isHometown('Tijuana', 'Sonora')).toBe(false);
    expect(isHometown('Hermosillo', undefined)).toBe(false);
  });
});

describe('listas', () => {
  it('busca por origen o destino y por día en la hora de salida', () => {
    const trips = [trip(), trip({ id: 'r2', origin: 'Tijuana', destination: 'Culiacán' })];
    expect(filterRaites(trips, 'hermo', '').map((t) => t.id)).toEqual(['r1']);
    expect(filterRaites(trips, 'culiacan', '').map((t) => t.id)).toEqual(['r2']);
    expect(filterRaites(trips, '', '2027-01-15')).toHaveLength(2);
    expect(filterRaites(trips, '', '2027-01-16')).toHaveLength(0);
  });

  it('resume el estado de mis raites', () => {
    const label = (item: Partial<Parameters<typeof myRaiteLabel>[0]>) =>
      myRaiteLabel({ trip: trip(), seat: null, pendingRequests: 0, ...item }, NOW);
    expect(label({})).toBe('3 de 3 libres');
    expect(label({ pendingRequests: 1 })).toBe('1 solicitud');
    expect(label({ seat: 'accepted' })).toBe('Tienes lugar');
    expect(label({ seat: 'accepted', trip: trip({ status: 'cancelled' }) })).toBe('Cancelado');
    expect(label({ seat: 'pending', trip: trip({ departsAt: '2027-01-01T00:00:00Z' }) })).toBe('Ya salió');
  });
});

describe('detalle', () => {
  const state = (mySeat: any, extra: Partial<RaiteTrip> = {}, me = 'yo') =>
    raiteState({ trip: trip(extra), mySeat }, me, NOW);

  it('dice en qué está el raite para cada quien', () => {
    expect(state(null)).toBe('open');
    expect(state(null, { seatsTaken: 3 })).toBe('full');
    expect(state('accepted', { seatsTaken: 3 })).toBe('accepted');
    expect(state('pending')).toBe('pending');
    expect(state('cancelled')).toBe('seat_cancelled');
    expect(state('cancelled', { status: 'cancelled' })).toBe('cancelled');
    expect(state('rejected', { status: 'cancelled' })).toBe('rejected');
    expect(state('accepted', { departsAt: '2027-01-01T00:00:00Z' })).toBe('departed');
    expect(state(null, {}, 'd1')).toBe('driving');
  });

  it('el texto para compartir lleva ruta, hora local y conductor', () => {
    const text = tripSummary(trip());
    expect(text).toContain('de Mexicali a Hermosillo');
    expect(text).toContain('Viernes 15 de enero, 4:00 p.m. (hora de Mexicali)');
    expect(text).toContain('Diego R.');
  });
});

describe('horas en teléfonos distintos', () => {
  const RealFormat = Intl.DateTimeFormat;
  afterEach(() => {
    Intl.DateTimeFormat = RealFormat;
  });

  it('lee la hora de un iPhone en formato de 24 horas, que no escribe AM ni PM', () => {
    const formatted = (text: string) => {
      Intl.DateTimeFormat = function () {
        return { format: () => text };
      } as any;
      return toZoned('2027-01-16T00:00:00Z', 'America/Tijuana').hour;
    };
    expect(formatted('01/15/2027, 16:00')).toBe(16);
    expect(formatted('01/15/2027, 00:30')).toBe(0);
    expect(formatted('01/15/2027, 24:30')).toBe(0);
    expect(formatted('01/15/2027, 04:00 PM')).toBe(16);
    expect(formatted('01/15/2027, 12:00 a. m.')).toBe(0);
  });

  it('una zona que el teléfono no conoce no tira la app', () => {
    expect(() => toZoned('2027-01-15T08:00:00Z', 'America/No_Existe')).not.toThrow();
  });

  it('Ciudad Juárez usa la zona de Denver, que existe en teléfonos viejos', () => {
    const zones: (string | undefined)[] = [];
    Intl.DateTimeFormat = function (locale: string, options: any) {
      zones.push(options.timeZone);
      return new RealFormat(locale, options);
    } as any;
    toZoned('2027-01-15T08:00:00Z', 'America/Ciudad_Juarez');
    expect(zones).toEqual(['America/Denver']);
  });

  it('«Juárez» es Ciudad Juárez solo o con Chihuahua, no como colonia, calle o municipio de otro estado', () => {
    for (const place of ['Juárez', 'juarez ', 'Juárez, Chihuahua', 'Juárez, Chih.', 'Juarez Chihuahua']) {
      expect(placeTimeZone(place)).toBe('America/Denver');
    }
    expect(placeTimeZone('Juárez, Mexicali')).toBe('America/Tijuana');
    expect(placeTimeZone('Juárez y Reforma, Tijuana')).toBe('America/Tijuana');
    expect(placeTimeZone('Juárez, Nuevo León')).toBe('America/Mexico_City');
    expect(placeTimeZone('Juárez, Edo. Méx.')).toBeNull();
    expect(isHometown('Juárez, Chihuahua', 'Chihuahua')).toBe(true);
    expect(isHometown('Juárez, Nuevo León', 'Chihuahua')).toBe(false);
    expect(isHometown('Mexicali, Juárez', 'Chihuahua')).toBe(false);
  });
});
