import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { confirmAdult, hasConfirmedAdult } from '../services/adultConfirmationService';
import { logError } from '../services/monitoring';

/**
 * Pide la confirmación de 18+ una sola vez antes de `action`. `guard` la ejecuta de inmediato si ya se había
 * confirmado; si no, abre la hoja (`sheet`) y la ejecuta al confirmar.
 */
export function useAdultGate(userId?: string | null) {
  const confirmed = useRef(false);
  const checking = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guard = useCallback(
    async (action: () => void) => {
      if (!userId || checking.current) return;
      checking.current = true;
      try {
        confirmed.current ||= await hasConfirmedAdult(userId);
        if (confirmed.current) {
          action();
          return;
        }
        pending.current = action;
        setError(null);
        setVisible(true);
      } catch (e) {
        logError('Error consultando la confirmación de edad', e);
        Alert.alert('No pudimos continuar', 'Revisa tu conexión e inténtalo de nuevo.');
      } finally {
        checking.current = false;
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
      pending.current?.();
      pending.current = null;
    } catch (e) {
      logError('Error guardando la confirmación de edad', e);
      setError('No pudimos guardarlo. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }, []);

  return { guard, sheet: { visible, saving, error, onConfirm, onClose } };
}
