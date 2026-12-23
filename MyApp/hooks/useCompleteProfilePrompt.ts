import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { useUser } from '../context/UserContext';
import { hasSeenProfilePrompt, markProfilePromptSeen } from '../services/profilePromptService';

import { logError } from '../services/monitoring';

/**
 * Abre «Completa tu perfil» una sola vez a quien no tenga campus. Va en el layout del drawer porque
 * ahí llegan todas las altas: correo (con o sin confirmación), Google y Apple.
 */
export function useCompleteProfilePrompt() {
  const router = useRouter();
  const { user, userProfile } = useUser();
  const checkedFor = useRef<string | null>(null);

  const userId = user?.id;
  const needsCampus =
    !!userId && userProfile?.uid === userId && !userProfile.isAdmin && !userProfile.campusId;

  useEffect(() => {
    if (!needsCampus || !userId || checkedFor.current === userId) return;
    checkedFor.current = userId;
    (async () => {
      try {
        if (await hasSeenProfilePrompt(userId)) return;
        // Se marca al mostrarla: salir con el botón atrás también cuenta como saltarla.
        await markProfilePromptSeen(userId);
        router.push('/extra/completeProfile');
      } catch (error) {
        logError('Error al ofrecer completar el perfil', error);
      }
    })();
  }, [needsCampus, userId, router]);
}
