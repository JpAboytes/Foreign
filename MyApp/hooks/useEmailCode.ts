import { useCallback, useEffect, useRef, useState } from 'react';
import {
  confirmUniversityCode,
  sendUniversityCode,
  type ConfirmCodeResult,
  type SendCodeStatus,
} from '../services/universityService';
import { logError } from '../services/monitoring';

export const CODE_LENGTH = 6;
const RESEND_SECONDS = 45;
/** Vence a los 10 minutos; el margen deja tiempo para escribirlo. */
const REUSE_MS = 8 * 60 * 1000;

export const SEND_ERRORS: Record<Exclude<SendCodeStatus, 'ok'>, string> = {
  invalid_email: 'Escribe tu correo completo, como nombre@tu-uni.mx.',
  unknown_domain: 'Ese correo no es de una universidad de la lista. Usa el que te dio tu escuela.',
  rate_limited: 'Ya pediste 3 códigos. Inténtalo otra vez en una hora.',
  daily_limit: 'Hoy ya no podemos mandar más códigos. Inténtalo mañana.',
  unavailable: 'No pudimos mandar el código. Inténtalo de nuevo más tarde.',
};

type Confirmed = Extract<ConfirmCodeResult, { status: 'ok' | 'in_review' }>;

/** El código que llega a un correo: mandarlo, esperar para reenviarlo y confirmarlo. */
export function useEmailCode(
  onConfirmed: (result: Confirmed, email: string) => void,
  /** El servidor borra el código al usarlo: si se perdió su respuesta, el reintento sale como vencido. Aquí se busca qué quedó. */
  findConfirmed: (email: string) => Promise<Confirmed | null>,
) {
  const [code, setCodeValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [needsNewCode, setNeedsNewCode] = useState(false);
  const [busy, setBusy] = useState<'sending' | 'confirming' | null>(null);
  const [sent, setSent] = useState<{ email: string; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const working = useRef(false);

  const resendAt = sent ? sent.at + RESEND_SECONDS * 1000 : 0;

  // El teléfono pausa los temporizadores al cambiar a la app de correo: se compara contra la hora, no se descuenta.
  useEffect(() => {
    if (resendAt <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= resendAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  const setCode = useCallback((value: string) => {
    setCodeValue(value.replace(/\D/g, '').slice(0, CODE_LENGTH));
    setError(null);
  }, []);

  /** Manda un código. El motivo de un rechazo se devuelve y también queda en `error`. */
  const send = useCallback(async (email: string): Promise<SendCodeStatus> => {
    const address = email.trim();
    setBusy('sending');
    setError(null);
    const status = await sendUniversityCode(address).catch((e): SendCodeStatus => {
      logError('Error pidiendo el código', e);
      return 'unavailable';
    });
    setBusy(null);
    if (status !== 'ok') {
      setError(SEND_ERRORS[status]);
      return status;
    }
    setCodeValue('');
    setNeedsNewCode(false);
    setNow(Date.now());
    setSent({ email: address, at: Date.now() });
    return status;
  }, []);

  const confirm = useCallback(async () => {
    if (working.current) return;
    working.current = true;
    setBusy('confirming');
    setError(null);
    try {
      const email = sent?.email ?? '';
      const answer = await confirmUniversityCode(code);
      const result = (answer.status === 'expired' && (await findConfirmed(email))) || answer;
      if (result.status === 'ok' || result.status === 'in_review') {
        onConfirmed(result, email);
      } else if (result.status === 'wrong_code' && result.attemptsLeft > 0) {
        const left = result.attemptsLeft === 1 ? 'Te queda 1 intento.' : `Te quedan ${result.attemptsLeft} intentos.`;
        setError(`Ese código no es correcto. ${left}`);
      } else if (result.status === 'email_taken') {
        setNeedsNewCode(true);
        setError('Ese correo ya verificó otra cuenta.');
      } else {
        setNeedsNewCode(true);
        setError(
          result.status === 'expired'
            ? 'Ese código ya venció. Pide uno nuevo.'
            : 'Ya no te quedan intentos con este código. Pide uno nuevo.',
        );
      }
    } catch (e) {
      logError('Error confirmando el código', e);
      setError('No pudimos revisar el código. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      working.current = false;
      setBusy(null);
    }
  }, [code, sent, onConfirmed, findConfirmed]);

  /** ¿Sigue sirviendo el último código mandado a ese correo? Evita gastar otro al regresar a corregir un dato. */
  const canReuse = (email: string): boolean =>
    !needsNewCode && !!sent && sent.email === email.trim() && Date.now() - sent.at < REUSE_MS;

  const clear = useCallback(() => {
    setCodeValue('');
    setError(null);
  }, []);

  return {
    email: sent?.email ?? '',
    code,
    setCode,
    error,
    busy,
    canConfirm: code.length === CODE_LENGTH && !needsNewCode,
    resendIn: Math.max(0, Math.ceil((resendAt - now) / 1000)),
    send,
    resend: () => send(sent?.email ?? ''),
    confirm,
    canReuse,
    clear,
  };
}

export type EmailCode = ReturnType<typeof useEmailCode>;
