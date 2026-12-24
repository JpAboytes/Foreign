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
  /** Sobre un fondo claro o morado usa `colors.onLight`. */
  color?: string;
  /** Para renglones angostos: el botón mide lo que el icono y el resto del área se toca alrededor. */
  compact?: boolean;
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
  color = colors.textMuted,
  compact = false,
  style,
}: ModerationActionsProps) {
  const { openReportMenu, confirmBlock } = useModeration(currentUserId);
  if (!currentUserId || !authorId || authorId === currentUserId) return null;

  const box = compact ? size : touchTarget;
  const slop = (touchTarget - box) / 2;
  // Los dos botones van juntos: hacia adentro el área no se encima.
  const inner = Math.min(slop, 5);

  return (
    <View style={[styles.row, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={reportTitle}
        onPress={() => openReportMenu(targetType, targetId, reportTitle)}
        hitSlop={{ top: slop, bottom: slop, left: slop, right: inner }}
        style={({ pressed }) => [styles.action, { width: box, height: box }, pressed && styles.pressed]}
      >
        <Ionicons name="flag-outline" size={size} color={color} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Bloquear usuario"
        onPress={() => confirmBlock(authorId, authorName, onBlocked)}
        hitSlop={{ top: slop, bottom: slop, left: inner, right: slop }}
        style={({ pressed }) => [styles.action, { width: box, height: box }, pressed && styles.pressed]}
      >
        <Ionicons name="ban-outline" size={size} color={color} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  action: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
