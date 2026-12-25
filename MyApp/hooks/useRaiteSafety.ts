import { useCallback, useRef, useState } from 'react';
import { confirmAdult, hasConfirmedAdult } from '../services/adultConfirmationService';
import { logError } from '../services/monitoring';
import { hasSeenRaiteTips, markRaiteTipsSeen } from '../services/raiteTipsService';

const CONNECTION_ERROR = 'No se pudo. Revisa tu conexión e inténtalo de nuevo.';

const RAITE_TIPS = { hasSeen: hasSeenRaiteTips, markSeen: markRaiteTipsSeen };

/**
 * Antes de la primera publicación o solicitud muestra «Antes de viajar». `guard(acción)` la ejecuta de una vez si ya
 * se vio y se declaró la mayoría de edad, y espera a que termine; si no, la guarda y la retoma al continuar.
 * Planes la usa con sus propios consejos (`tips`, una constante).
 */
export function useRaiteSafety(userId: string | null | undefined, tips = RAITE_TIPS) {
  const [visible, setVisible] = useState(false);
  const [needsAdult, setNeedsAdult] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<(() => unknown) | null>(null);

  const guard = useCallback(
    async (action: () => unknown) => {
      if (!userId) return;
      const [adult, seen] = await Promise.all([hasConfirmedAdult(userId), tips.hasSeen(userId)]);
      if (adult && seen) {
        await action();
        return;
      }
      pending.current = action;
      setNeedsAdult(!adult);
      setError(null);
      setVisible(true);
    },
    [userId, tips],
  );

  const accept = useCallback(async () => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      if (needsAdult) await confirmAdult();
      await tips.markSeen(userId);
      setVisible(false);
      void pending.current?.();
      pending.current = null;
    } catch (e) {
      logError('Error guardando la declaración de edad', e);
      setError(CONNECTION_ERROR);
    } finally {
      setSaving(false);
    }
  }, [userId, needsAdult, tips]);

  const dismiss = useCallback(() => {
    pending.current = null;
    setVisible(false);
  }, []);

  return { guard, sheet: { visible, needsAdult, saving, error, onAccept: accept, onClose: dismiss } };
}
