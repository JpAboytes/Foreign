import { supabase } from './supabase/client';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';

export type SendCodeStatus =
  | 'ok' | 'invalid_email' | 'unknown_domain' | 'rate_limited' | 'daily_limit' | 'unavailable';
export type ConfirmCodeResult =
  | { status: 'ok'; university: string; requestId?: string }
  /** El dominio aún no está aprobado: la solicitud pasó a revisión. */
  | { status: 'in_review' }
  | { status: 'wrong_code'; attemptsLeft: number }
  | { status: 'no_attempts' | 'expired' | 'email_taken' };

export interface UniversityVerification {
  /** expiring: vence en 30 días o menos. domain_removed: el dominio ya no está aprobado. */
  status: 'none' | 'verified' | 'expiring' | 'expired' | 'domain_removed';
  university?: string;
  email?: string;
  expiresAt?: string;
}

export interface UniversityRequest {
  id: string;
  name: string;
  campus: string;
  city: string;
  state: string;
  /** null si pidió sin correo o si ya se borró el de una rechazada. */
  email: string | null;
  status: 'awaiting_code' | 'in_review' | 'approved' | 'rejected';
  rejectionReason: string | null;
  resolvedAt: string | null;
}

export interface UniversityRequestInput {
  name: string;
  campus: string;
  city: string;
  state: string;
  email: string | null;
}

export type SubmitRequestResult =
  | { status: 'campus_exists'; campusId: string; university: string }
  | {
      status:
        | 'code_required' | 'in_review' | 'already_open' | 'invalid_text' | 'invalid_state' | 'invalid_email'
        | 'personal_email' | 'email_taken';
    };

const SEND_FAILURES: SendCodeStatus[] = ['invalid_email', 'unknown_domain', 'rate_limited', 'daily_limit'];

// Universidad con la que la persona verificó su correo, o null si no lo ha hecho o ya venció.
export const getVerifiedUniversity = async (userId: string): Promise<string | null> => {
  const { data, error } = await supabase
    .from('university_verifications')
    .select('university')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.university ?? null;
};

// Mi verificación, también si ya venció o se retiró su dominio.
export const getMyVerification = async (): Promise<UniversityVerification> => {
  const { data, error } = await supabase.rpc('my_university_verification');
  if (error) throw error;
  const row = data as {
    status: UniversityVerification['status'];
    university?: string;
    email?: string;
    expires_at?: string;
  };
  return { status: row.status, university: row.university, email: row.email, expiresAt: row.expires_at };
};

// Siglas de la universidad verificada de un perfil, o null.
export const getUniversityBadge = async (userId: string): Promise<string | null> => {
  const { data, error } = await supabase.rpc('get_university_badge', { p_user_id: userId });
  if (error) throw error;
  return data ?? null;
};

// Mi última solicitud. Se filtra por usuario porque un admin también lee las de los demás.
export const getMyUniversityRequest = async (userId: string): Promise<UniversityRequest | null> => {
  const { data, error } = await supabase
    .from('university_requests')
    .select('id, name, campus, city, state, email, status, rejection_reason, resolved_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    campus: data.campus,
    city: data.city,
    state: data.state,
    email: data.email,
    status: data.status as UniversityRequest['status'],
    rejectionReason: data.rejection_reason,
    resolvedAt: data.resolved_at,
  };
};

export const submitUniversityRequest = async (request: UniversityRequestInput): Promise<SubmitRequestResult> => {
  [request.name, request.campus, request.city].forEach(assertCleanContent);
  const { data, error } = await supabase.rpc('submit_university_request', {
    p_name: request.name,
    p_campus: request.campus,
    p_city: request.city,
    p_state: request.state,
    ...(request.email ? { p_email: request.email } : {}),
  });
  if (error) throw mapServerContentError(error);
  const result = data as { status: SubmitRequestResult['status']; campus_id?: string; university?: string };
  if (result.status === 'campus_exists') {
    return { status: 'campus_exists', campusId: result.campus_id ?? '', university: result.university ?? '' };
  }
  return { status: result.status };
};

// Verifica sin código si la cuenta ya usa ese correo y lo confirmó. `not_available`: hay que pedir código.
export const verifyWithAccountEmail = async (): Promise<
  { status: 'ok'; university: string } | { status: 'not_available' | 'email_taken' }
> => {
  const { data, error } = await supabase.rpc('verify_with_account_email');
  if (error) throw error;
  const result = data as { status: 'ok' | 'not_available' | 'email_taken'; university?: string };
  return result.status === 'ok' ? { status: 'ok', university: result.university ?? '' } : { status: result.status };
};

// Pide el código. Los rechazos llegan con un estado HTTP de error y el motivo en el cuerpo.
export const sendUniversityCode = async (email: string): Promise<SendCodeStatus> => {
  const { error } = await supabase.functions.invoke('send-university-code', { body: { email: email.trim() } });
  if (!error) return 'ok';
  const response = (error as { context?: { json?: () => Promise<any> } }).context;
  const body = await response?.json?.().catch(() => null);
  return SEND_FAILURES.includes(body?.status) ? body.status : 'unavailable';
};

export const confirmUniversityCode = async (code: string): Promise<ConfirmCodeResult> => {
  const { data, error } = await supabase.rpc('confirm_university_verification', { p_code: code });
  if (error) throw error;
  const result = data as {
    status: ConfirmCodeResult['status'];
    university?: string;
    request_id?: string;
    attempts_left?: number;
  };
  if (result.status === 'ok') {
    return { status: 'ok', university: result.university ?? '', requestId: result.request_id };
  }
  if (result.status === 'wrong_code') return { status: 'wrong_code', attemptsLeft: result.attempts_left ?? 0 };
  return { status: result.status };
};
