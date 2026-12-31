import { useCallback, useRef, useState } from 'react';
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
  const loaded = useRef(false);

  const renews = useCallback(
    (address: string) =>
      !!verification?.email && verification.status !== 'domain_removed' && verification.email === address.trim().toLowerCase(),
    [verification],
  );

  // Vencimiento que había al pedir el código: si al buscarlo es otro, el código sí contó.
  const expiresBefore = useRef<string | undefined>(undefined);

  const code = useEmailCode(
    (result, address) => {
      if (result.status === 'in_review') onInReview();
      else onVerified({ university: result.university, renewed: renews(address), byCode: true });
    },
    async (address) => {
      const sentTo = address.toLowerCase();
      const current = await getMyVerification();
      if (current.status === 'verified' && current.email === sentTo && current.expiresAt !== expiresBefore.current) {
        return { status: 'ok', university: current.university ?? '' };
      }
      const request = await getMyUniversityRequest(userId);
      return request?.status === 'in_review' && request.email === sentTo ? { status: 'in_review' } : null;
    },
  );
  const { send: sendCode, clear } = code;

  const show = useCallback((current: UniversityVerification) => {
    setVerification(current);
    if (current.status === 'verified' || current.status === 'expiring') {
      setStep((step) => (step === 'code' ? step : 'status'));
    } else if (current.status === 'expired') {
      setEmailValue((typed) => typed || (current.email ?? ''));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      show(await getMyVerification());
      loaded.current = true;
    } catch (e) {
      logError('Error cargando la verificación', e);
      setFailed(true);
    }
    setLoading(false);
  }, [show]);

  // También al volver: pudo mandar la solicitud, o verificarse en otra pantalla abierta desde aquí.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (loaded.current) {
        getMyVerification()
          .then((current) => active && show(current))
          .catch((e) => logError('Error actualizando la verificación', e));
      } else {
        void load();
      }
      // Solo agrega un enlace: sin ella se puede verificar igual.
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
    }, [userId, load, show]),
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
        // Renovar siempre va con código: sin él, los 12 meses contarían desde que se confirmó la cuenta y no desde hoy.
        if (accountEmail && !renews(address) && address.trim().toLowerCase() === accountEmail.toLowerCase()) {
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
        expiresBefore.current = verification?.expiresAt;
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
    [accountEmail, onVerified, renews, sendCode, verification?.expiresAt],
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
