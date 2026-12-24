import { useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import { blockUser, reportContent, REPORT_REASONS, ReportTarget } from '../services/moderationService';

// Android solo muestra 3 botones por alerta: los motivos van en varias, y tocar afuera cancela.
const ANDROID_REASONS_PER_ALERT = 2;

const askReason = (title: string, reasons: readonly string[], onChoose: (reason: string) => void) => {
  const cancel = { text: 'Cancelar', style: 'cancel' as const };
  const toButton = (reason: string) => ({ text: reason, onPress: () => onChoose(reason) });

  if (Platform.OS !== 'android') {
    Alert.alert(title, 'Elige el motivo', [...reasons.map(toButton), cancel]);
    return;
  }
  const rest = reasons.slice(ANDROID_REASONS_PER_ALERT);
  const last = rest.length
    ? { text: 'Más motivos', onPress: () => askReason(title, rest, onChoose) }
    : cancel;
  Alert.alert(
    title,
    'Elige el motivo. Toca afuera para cancelar.',
    [last, ...reasons.slice(0, ANDROID_REASONS_PER_ALERT).map(toButton)],
    { cancelable: true }
  );
};

// Flujo compartido de reportar / bloquear (Apple 1.2 y UGC de Google Play).
export function useModeration(currentUserId: string | null | undefined) {
  const openReportMenu = useCallback(
    (targetType: ReportTarget, targetId: string, title: string) => {
      if (!currentUserId) return;
      const send = async (reason: string) => {
        try {
          await reportContent(currentUserId, targetType, targetId, reason);
          Alert.alert('Reporte enviado', 'Gracias. Lo revisaremos pronto.');
        } catch {
          Alert.alert('Error', 'No se pudo enviar el reporte. Intenta de nuevo.');
        }
      };
      askReason(title, REPORT_REASONS, send);
    },
    [currentUserId]
  );

  const confirmBlock = useCallback(
    (blockedId: string, name: string | undefined, onBlocked?: (blockedId: string) => void) => {
      if (!currentUserId) return;
      Alert.alert('Bloquear usuario', `No verás más el contenido de ${name || 'este usuario'}.`, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Bloquear',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockUser(currentUserId, blockedId);
              onBlocked?.(blockedId);
            } catch {
              Alert.alert('Error', 'No se pudo bloquear al usuario. Intenta de nuevo.');
            }
          },
        },
      ]);
    },
    [currentUserId]
  );

  return { openReportMenu, confirmBlock };
}
