import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useModeration } from '../../hooks/useModeration';
import { ReportTarget } from '../../services/moderationService';
import { colors, touchTarget } from '../../theme';

interface ModerationActionsProps {
  currentUserId: string | null | undefined;
  // Autor del contenido (o usuario reportado); no se muestra si es el propio usuario.
  authorId: string | undefined;
  authorName?: string;
  targetType: ReportTarget;
  targetId: string;
  reportTitle: string;
  // Se llama tras bloquear al autor (para ocultar su contenido).
  onBlocked?: (blockedId: string) => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

// Iconos de reportar y bloquear, reutilizados en publicaciones, comentarios, foro y perfiles.
export default function ModerationActions({
  currentUserId,
  authorId,
  authorName,
  targetType,
  targetId,
  reportTitle,
  onBlocked,
  size = 22,
  style,
}: ModerationActionsProps) {
  const { openReportMenu, confirmBlock } = useModeration(currentUserId);
  if (!currentUserId || !authorId || authorId === currentUserId) return null;

  return (
    <View style={[styles.row, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={reportTitle}
        onPress={() => openReportMenu(targetType, targetId, reportTitle)}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Ionicons name="flag-outline" size={size} color={colors.textMuted} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Bloquear usuario"
        onPress={() => confirmBlock(authorId, authorName, onBlocked)}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Ionicons name="ban-outline" size={size} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  action: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
