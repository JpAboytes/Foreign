import { supabase } from './supabase/client';

export type SendCodeStatus = 'ok' | 'invalid_email' | 'unknown_domain' | 'rate_limited' | 'unavailable';
export type ConfirmCodeResult =
  | { status: 'ok'; university: string }
  | { status: 'wrong_code'; attemptsLeft: number }
  | { status: 'no_attempts' | 'expired' | 'email_taken' };

const SEND_FAILURES: SendCodeStatus[] = ['invalid_email', 'unknown_domain', 'rate_limited'];

// Universidad con la que la persona verificó su correo, o null si no lo ha hecho.
export const getVerifiedUniversity = async (userId: string): Promise<string | null> => {
  const { data, error } = await supabase
    .from('university_verifications')
    .select('university')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.university ?? null;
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
  const result = data as { status: ConfirmCodeResult['status']; university?: string; attempts_left?: number };
  if (result.status === 'ok') return { status: 'ok', university: result.university ?? '' };
  if (result.status === 'wrong_code') return { status: 'wrong_code', attemptsLeft: result.attempts_left ?? 0 };
  return { status: result.status };
};
