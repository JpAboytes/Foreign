import { useCallback, useRef, useState } from 'react';
import { joinPlan, PlanError } from '../services/planService';
import { hasSeenPlanTips, markPlanTipsSeen } from '../services/planTipsService';
import { useRaiteSafety } from './useRaiteSafety';

export const PLAN_TIPS = { hasSeen: hasSeenPlanTips, markSeen: markPlanTipsSeen };

/**
 * «Yo jalo»: pasa por los consejos de seguridad la primera vez y por el aviso si va alguien que la persona bloqueó.
 * `onSettled` recibe el error, o null si ya va; el botón sigue ocupado hasta que termina.
 */
export function usePlanJoin(
  userId: string | null | undefined,
  onSettled: (planId: string, error: unknown) => unknown,
) {
  const { guard, sheet: safety } = useRaiteSafety(userId, PLAN_TIPS);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [blockedId, setBlockedId] = useState<string | null>(null);
  const running = useRef(false);

  const send = useCallback(
    async (planId: string, acceptBlocked: boolean) => {
      running.current = true;
      setJoiningId(planId);
      try {
        await joinPlan(planId, acceptBlocked);
        await onSettled(planId, null);
      } catch (error) {
        const status = error instanceof PlanError ? error.status : null;
        if (status === 'blocked_attendee') setBlockedId(planId);
        // Ya había confirmado, desde otro teléfono o en un intento cuya respuesta se perdió.
        else if (status === 'already_going') await onSettled(planId, null);
        else await onSettled(planId, error);
      } finally {
        running.current = false;
        setJoiningId(null);
      }
    },
    [onSettled],
  );

  const join = useCallback(
    async (planId: string) => {
      if (running.current) return;
      running.current = true;
      setJoiningId(planId);
      try {
        await guard(() => send(planId, false));
      } catch (error) {
        await onSettled(planId, error);
      } finally {
        running.current = false;
        setJoiningId(null);
      }
    },
    [guard, send, onSettled],
  );

  return {
    join,
    joiningId,
    safety,
    blocked: {
      visible: blockedId !== null,
      onClose: useCallback(() => setBlockedId(null), []),
      onAccept: useCallback(() => {
        if (!blockedId || running.current) return;
        setBlockedId(null);
        void send(blockedId, true);
      }, [blockedId, send]),
    },
  };
}
