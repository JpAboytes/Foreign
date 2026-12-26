import { describe, it, expect } from '@jest/globals';
import type { UniversityRequest, UniversityVerification } from '../../services/universityService';
import { confirmedAccountEmail, daysLeft, isPersonalEmail, profileStatusRow, universityKey } from '../universities';

const NOW = Date.parse('2027-06-01T12:00:00Z');
const none: UniversityVerification = { status: 'none' };
const verified: UniversityVerification = { status: 'verified', university: 'CETYS' };
const request = (status: UniversityRequest['status'], resolvedAt: string | null = null) =>
  ({ status, resolvedAt }) as UniversityRequest;

describe('universidades', () => {
  it('compara nombres sin acentos, mayúsculas ni signos', () => {
    expect(universityKey('U.P. México')).toBe(universityKey('up mexico'));
  });

  it('reconoce correos personales sin confundir los institucionales', () => {
    for (const email of ['a@gmail.com', 'a@Hotmail.es', 'a@outlook.com.mx', 'a@live.com', 'a@yahoo.co.uk', 'a@privaterelay.appleid.com']) {
      expect([email, isPersonalEmail(email)]).toEqual([email, true]);
    }
    for (const email of ['a@cetys.edu.mx', 'a@mail.utoronto.ca', 'a@live.unam.mx', 'a@me.edu', 'a@alumnos.live.edu.mx', 'a@outlook.edu.mx']) {
      expect([email, isPersonalEmail(email)]).toEqual([email, false]);
    }
  });

  it('solo da por confirmado un correo de la cuenta si salió un correo o viene de Google o Apple', () => {
    const email = 'Ana@ucostaazul.mx';
    expect(confirmedAccountEmail({ email, email_confirmed_at: '2026-01-01' })).toBeNull();
    expect(confirmedAccountEmail({ email, email_confirmed_at: '2026-01-02', confirmation_sent_at: '2026-01-01' })).toBe('ana@ucostaazul.mx');
    expect(confirmedAccountEmail({ email, identities: [{ provider: 'google', identity_data: { email, email_verified: true } }] })).toBe('ana@ucostaazul.mx');
    expect(confirmedAccountEmail({ email: 'a@gmail.com', email_confirmed_at: '2026-01-02', confirmation_sent_at: '2026-01-01' })).toBeNull();
  });

  it('cuenta los días que quedan', () => {
    expect(daysLeft('2027-06-08T11:00:00Z', NOW)).toBe('7 días');
    expect(daysLeft('2027-06-01T13:00:00Z', NOW)).toBe('1 día');
  });
});

describe('fila de estado del perfil', () => {
  const row = (verification: UniversityVerification, req: UniversityRequest | null, profile = {}) =>
    profileStatusRow({ verification, request: req, campusId: 'c1', ...profile }, NOW);
  const typed = { campusId: null, university: 'Universidad Costa Azul' };

  it('gana la más importante', () => {
    const expired: UniversityVerification = { status: 'expired', university: 'CETYS' };
    expect(row(expired, request('rejected', '2027-05-30T00:00:00Z'), typed)?.opens).toBe('request');
    expect(row(expired, null, typed)?.title).toBe('Tu verificación venció');
    expect(row({ status: 'expiring', expiresAt: '2027-06-08T11:00:00Z' }, null, typed)?.title).toBe('Tu verificación vence en 7 días');
    expect(row(none, null, typed)?.opens).toBe('requestForm');
    expect(row(none, null)?.title).toBe('Verifica tu correo de la universidad');
    expect(row({ status: 'domain_removed' }, null)?.opens).toBe('verify');
  });

  it('en revisión o verificado y con campus no lleva fila', () => {
    expect(row(none, request('in_review'), typed)).toBeNull();
    expect(row(verified, null)).toBeNull();
  });

  it('activada sin campus pide elegirlo', () => {
    expect(row(none, request('approved'), typed)?.opens).toBe('editProfile');
    expect(row(verified, null, typed)?.opens).toBe('editProfile');
  });

  it('una rechazada hace más de 30 días ya no se recuerda', () => {
    expect(row(verified, request('rejected', '2027-04-01T00:00:00Z'))).toBeNull();
  });
});
