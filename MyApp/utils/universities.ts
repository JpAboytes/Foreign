import type { UniversityRequest, UniversityVerification } from '../services/universityService';
import { raitesEnabled } from './features';

export const NOT_AFFILIATED =
  'Foreign es una app independiente. No está afiliada a ninguna universidad ni cuenta con su respaldo.';

/** Para comparar siglas y nombres. Debe coincidir con private.university_key (migración 20261225000044). */
export const universityKey = (text: string): string =>
  text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

export const emailDomain = (email: string): string => email.trim().toLowerCase().split('@')[1] ?? '';

export const isCompleteEmail = (email: string): boolean => /^\S+@\S+\.\S+$/.test(email.trim());

// Solo para avisar antes de mandar nada: la lista que decide es private.personal_email_domains, en la base.
const PERSONAL_DOMAIN =
  /^((gmail|googlemail|icloud|me|mac|aol|ymail|zoho|mail|protonmail|privaterelay\.appleid)\.com|proton\.me|(outlook|hotmail|live|yahoo|msn|gmx)(\.com?)?\.[a-z]+)$/;

export const isPersonalEmail = (email: string): boolean => PERSONAL_DOMAIN.test(emailDomain(email));

type Account = {
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmation_sent_at?: string | null;
  identities?: { provider: string; identity_data?: Record<string, unknown> | null }[] | null;
};

/**
 * Correo de la cuenta si ya se confirmó y puede ser de una universidad; si no, null. Sigue la regla de
 * private.account_email_proof: antes Auth llenaba email_confirmed_at sin mandar ningún correo. Si aquí sale mal,
 * el servidor igual pide el código.
 */
export const confirmedAccountEmail = (account: Account | null | undefined): string | null => {
  const email = account?.email?.toLowerCase();
  if (!account || !email || isPersonalEmail(email)) return null;
  const { email_confirmed_at: confirmed, confirmation_sent_at: sent } = account;
  const byLink = !!confirmed && !!sent && Date.parse(confirmed) >= Date.parse(sent);
  const byProvider = (account.identities ?? []).some(
    ({ provider, identity_data: data }) =>
      (provider === 'google' || provider === 'apple') &&
      String(data?.email ?? '').toLowerCase() === email &&
      String(data?.email_verified) === 'true',
  );
  return byLink || byProvider ? email : null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** «7 días»; al menos 1. */
export const daysLeft = (expiresAt: string, now = Date.now()): string => {
  const days = Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / DAY_MS));
  return days === 1 ? '1 día' : `${days} días`;
};

export const isVerified = (verification: UniversityVerification | null | undefined): boolean =>
  verification?.status === 'verified' || verification?.status === 'expiring';

/** Una rechazada deja de recordarse cuando también se borra su correo. */
const REJECTED_REMINDER_DAYS = 30;

export type ProfileStatusRow = {
  icon: 'alert-circle-outline' | 'time-outline' | 'school-outline' | 'shield-checkmark-outline';
  tone?: 'bad';
  title: string;
  text: string;
  opens: 'request' | 'requestForm' | 'verify' | 'editProfile';
};

type StatusInput = {
  verification: UniversityVerification;
  request: UniversityRequest | null;
  campusId?: string | null;
  university?: string;
};

/** Fila de estado del perfil propio: solo una, la más importante. */
export const profileStatusRow = (
  { verification, request, campusId, university }: StatusInput,
  now = Date.now(),
): ProfileStatusRow | null => {
  const rejectedRecently =
    request?.status === 'rejected' &&
    (!request.resolvedAt || now - Date.parse(request.resolvedAt) < REJECTED_REMINDER_DAYS * DAY_MS);
  if (rejectedRecently) {
    return {
      icon: 'alert-circle-outline',
      tone: 'bad',
      title: 'No pudimos agregar tu universidad',
      text: 'Ve el motivo y pídela otra vez.',
      opens: 'request',
    };
  }
  if (verification.status === 'expired') {
    return {
      icon: 'alert-circle-outline',
      tone: 'bad',
      title: 'Tu verificación venció',
      text: 'Ya no se ve la insignia. Renueva tu correo.',
      opens: 'verify',
    };
  }
  if (verification.status === 'expiring' && verification.expiresAt) {
    return {
      icon: 'time-outline',
      title: `Tu verificación vence en ${daysLeft(verification.expiresAt, now)}`,
      text: raitesEnabled() ? 'Renuévala para seguir usando Raites.' : 'Renuévala para conservar la insignia.',
      opens: 'verify',
    };
  }
  // En revisión basta la píldora de la portada.
  if (request?.status === 'in_review') return null;
  if (!campusId && (request?.status === 'approved' || isVerified(verification))) {
    return {
      icon: 'school-outline',
      title: 'Tu universidad ya está en Foreign',
      text: 'Elige tu campus.',
      opens: 'editProfile',
    };
  }
  if (!campusId && university) {
    return {
      icon: 'school-outline',
      title: 'Agrega tu universidad a Foreign',
      text: 'Todavía no está en la lista. Solicítala aquí.',
      opens: 'requestForm',
    };
  }
  if (isVerified(verification)) return null;
  return {
    icon: 'shield-checkmark-outline',
    title: 'Verifica tu correo de la universidad',
    text: raitesEnabled()
      ? 'Tu perfil llevará la insignia y podrás usar Raites.'
      : 'Tu perfil llevará la insignia.',
    opens: 'verify',
  };
};
