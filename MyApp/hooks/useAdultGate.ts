import { useCallback, useRef, useState } from 'react';
import { Alert } from '../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { confirmAdult, hasConfirmedAdult } from '../services/adultConfirmationService';
import { logError } from '../services/monitoring';

/**
 * Pide la confirmación de 18+ una sola vez antes de `action`. `guard` la ejecuta de inmediato si ya se había
 * confirmado; si no, abre la hoja (`sheet`) y la ejecuta al confirmar. Si la persona ya salió de la pantalla, no
 * hace nada.
 */
export function useAdultGate(userId?: string | null) {
  const confirmed = useRef(false);
  const checkingRef = useRef(false);
  const focused = useRef(true);
  const pending = useRef<(() => void) | null>(null);
  const [checking, setChecking] = useState(false);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, [])
  );

  const guard = useCallback(
    async (action: () => void) => {
      if (!userId || checkingRef.current) return;
      checkingRef.current = true;
      setChecking(true);
      try {
        confirmed.current ||= await hasConfirmedAdult(userId);
        if (!focused.current) return;
        if (confirmed.current) {
          action();
          return;
        }
        pending.current = action;
        setError(null);
        setVisible(true);
      } catch (e) {
        logError('Error consultando la confirmación de edad', e);
        if (focused.current) Alert.alert('No pudimos continuar', 'Revisa tu conexión e inténtalo de nuevo.');
      } finally {
        checkingRef.current = false;
        setChecking(false);
      }
    },
    [userId]
  );

  const onClose = useCallback(() => {
    pending.current = null;
    setVisible(false);
  }, []);

  const onConfirm = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      await confirmAdult();
      confirmed.current = true;
      setVisible(false);
      if (focused.current) pending.current?.();
      pending.current = null;
    } catch (e) {
      logError('Error guardando la confirmación de edad', e);
      setError('No pudimos guardarlo. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }, []);

  return { guard, checking, sheet: { visible, saving, error, onConfirm, onClose } };
}
