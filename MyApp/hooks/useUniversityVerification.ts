import { useCallback, useEffect, useState } from 'react';
import { confirmUniversityCode, sendUniversityCode, type SendCodeStatus } from '../services/universityService';
import { logError } from '../services/monitoring';

export const CODE_LENGTH = 6;
const RESEND_SECONDS = 45;

const SEND_ERRORS: Record<Exclude<SendCodeStatus, 'ok'>, string> = {
  invalid_email: 'Escribe tu correo completo, como nombre@tu-uni.mx.',
  unknown_domain: 'Ese correo no es de una universidad de la lista. Usa el que te dio tu escuela.',
  rate_limited: 'Ya pediste 3 códigos. Inténtalo otra vez en una hora.',
  unavailable: 'No pudimos mandar el código. Inténtalo de nuevo más tarde.',
};

/** Verificar el correo de la universidad: pedir el código, escribirlo y confirmarlo. */
export function useUniversityVerification(onVerified: (university: string) => void) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCodeValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [needsNewCode, setNeedsNewCode] = useState(false);
  const [busy, setBusy] = useState<'sending' | 'confirming' | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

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

  const send = useCallback(async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(SEND_ERRORS.invalid_email);
      return;
    }
    setBusy('sending');
    setError(null);
    const status = await sendUniversityCode(email).catch((e): SendCodeStatus => {
      logError('Error pidiendo el código', e);
      return 'unavailable';
    });
    setBusy(null);
    if (status !== 'ok') {
      setError(SEND_ERRORS[status]);
      return;
    }
    setCodeValue('');
    setNeedsNewCode(false);
    setNow(Date.now());
    setResendAt(Date.now() + RESEND_SECONDS * 1000);
    setStep('code');
  }, [email]);

  const confirm = useCallback(async () => {
    setBusy('confirming');
    setError(null);
    try {
      const result = await confirmUniversityCode(code);
      if (result.status === 'ok') {
        onVerified(result.university);
      } else if (result.status === 'wrong_code' && result.attemptsLeft > 0) {
        const left = result.attemptsLeft === 1 ? 'Te queda 1 intento.' : `Te quedan ${result.attemptsLeft} intentos.`;
        setError(`Ese código no es correcto. ${left}`);
      } else if (result.status === 'email_taken') {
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
      setBusy(null);
    }
  }, [code, onVerified]);

  const useOtherEmail = useCallback(() => {
    setStep('email');
    setCodeValue('');
    setNeedsNewCode(false);
    setError(null);
  }, []);

  return {
    step,
    email,
    setEmail: useCallback((value: string) => {
      setEmail(value);
      setError(null);
    }, []),
    code,
    setCode,
    error,
    busy,
    canConfirm: code.length === CODE_LENGTH && !needsNewCode,
    resendIn: Math.max(0, Math.ceil((resendAt - now) / 1000)),
    send,
    confirm,
    useOtherEmail,
  };
}
