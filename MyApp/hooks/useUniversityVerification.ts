import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  getMyUniversityRequest,
  getMyVerification,
  verifyWithAccountEmail,
  type UniversityVerification,
} from '../services/universityService';
import { logError } from '../services/monitoring';
import { emailDomain, isCompleteEmail, isPersonalEmail } from '../utils/universities';
import { SEND_ERRORS, useEmailCode } from './useEmailCode';

type Options = {
  userId: string;
  /** Con el que entra a Foreign: si ya lo confirmó, no hace falta código. */
  accountEmail?: string | null;
  initialEmail?: string;
  onVerified: (result: { university: string; renewed: boolean; byCode: boolean }) => void;
  /** El código era de una solicitud que apenas pasa a revisión. */
  onInReview: () => void;
};

/** Verificar el correo de la universidad: estado actual, pedir el código y confirmarlo. */
export function useUniversityVerification({ userId, accountEmail, initialEmail = '', onVerified, onInReview }: Options) {
  const [verification, setVerification] = useState<UniversityVerification | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<'status' | 'email' | 'unknown' | 'code'>('email');
  const [email, setEmailValue] = useState(initialEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const working = useRef(false);

  const renews = useCallback(
    (address: string) =>
      !!verification?.email && verification.status !== 'domain_removed' && verification.email === address.trim().toLowerCase(),
    [verification],
  );

  const code = useEmailCode((result, address) => {
    if (result.status === 'in_review') onInReview();
    else onVerified({ university: result.university, renewed: renews(address), byCode: true });
  });
  const { send: sendCode, clear } = code;

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const current = await getMyVerification();
      setVerification(current);
      const active = current.status === 'verified' || current.status === 'expiring';
      setStep(active ? 'status' : 'email');
      if (current.status === 'expired') setEmailValue((typed) => typed || (current.email ?? ''));
    } catch (e) {
      logError('Error cargando la verificación', e);
      setFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // También al volver de mandarla. Solo agrega un enlace: sin ella se puede verificar igual.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getMyUniversityRequest(userId)
        .then((request) => {
          if (!active) return;
          const open = request?.status === 'in_review';
          setRequestOpen(open);
          if (open) setStep((current) => (current === 'unknown' ? 'email' : current));
        })
        .catch((e) => logError('Error buscando la solicitud de universidad', e));
      return () => {
        active = false;
      };
    }, [userId]),
  );

  const sendTo = useCallback(
    async (address: string) => {
      if (working.current) return;
      if (!isCompleteEmail(address)) {
        setEmailError(SEND_ERRORS.invalid_email);
        return;
      }
      working.current = true;
      setChecking(true);
      setEmailError(null);
      try {
        if (accountEmail && address.trim().toLowerCase() === accountEmail.toLowerCase()) {
          // Si falla, todavía se puede con código.
          const account = await verifyWithAccountEmail().catch(() => null);
          if (account?.status === 'ok') {
            onVerified({ university: account.university, renewed: renews(address), byCode: false });
            return;
          }
          if (account?.status === 'email_taken') {
            setEmailError('Ese correo ya verificó otra cuenta.');
            setStep('email');
            return;
          }
        }
        const status = await sendCode(address);
        if (status === 'ok') {
          setStep('code');
        } else if (status === 'unknown_domain' && !isPersonalEmail(address)) {
          setStep('unknown');
        } else {
          setEmailError(
            status === 'unknown_domain' ? 'Ese correo es personal. Usa el que te dio tu universidad.' : SEND_ERRORS[status],
          );
          setStep('email');
        }
      } finally {
        working.current = false;
        setChecking(false);
      }
    },
    [accountEmail, onVerified, renews, sendCode],
  );

  return {
    verification,
    requestOpen,
    loading,
    failed,
    reload: load,
    step,
    email,
    domain: emailDomain(email),
    setEmail: useCallback((value: string) => {
      setEmailValue(value);
      setEmailError(null);
      setStep('email');
    }, []),
    emailError,
    sending: checking,
    code,
    send: () => sendTo(email),
    renew: () => {
      setEmailValue(verification?.email ?? '');
      return sendTo(verification?.email ?? '');
    },
    useOtherEmail: useCallback(() => {
      setStep('email');
      setEmailValue('');
      setEmailError(null);
      clear();
    }, [clear]),
  };
}
