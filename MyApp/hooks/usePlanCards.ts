import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';
import { logError } from '../services/monitoring';
import { isExpectedPlanError, planErrorMessage } from '../utils/planMessages';
import { usePlanJoin } from './usePlanJoin';

/** Abrir y confirmar desde una lista de tarjetas. `reload` actualiza la lista cuando no se pudo confirmar. */
export function usePlanCards(userId: string | null | undefined, reload: () => Promise<void>) {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);

  const open = useCallback(
    (planId: string) => router.push({ pathname: '/extra/planDetail', params: { planId } }),
    [router],
  );

  const onSettled = useCallback(
    async (planId: string, failure: unknown) => {
      if (!failure) {
        open(planId);
        return;
      }
      if (!isExpectedPlanError(failure)) logError('Error al confirmar en un plan', failure);
      setProblem(planErrorMessage(failure));
      await reload();
    },
    [open, reload],
  );
  const { join, joiningId, safety, blocked } = usePlanJoin(userId, onSettled);

  return {
    open,
    join,
    joiningId,
    sheets: { safety, blocked, problem: { text: problem, onClose: useCallback(() => setProblem(null), []) } },
  };
}
