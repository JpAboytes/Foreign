import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  text: string;
  own: boolean;
  /** Hora, solo en el último mensaje de un grupo. */
  time?: string;
  /** Día, solo en el primer mensaje de cada día. */
  day?: string;
  /** Solo en mensajes ajenos: reportar o bloquear. */
  onLongPress?: () => void;
};

export default function MessageBubble({ text, own, time, day, onLongPress }: Props) {
  return (
    <View style={styles.message}>
      {!!day && (
        <AppText variant="caption" color={colors.textMuted} style={styles.day}>
          {day}
        </AppText>
      )}
      <Pressable
        onLongPress={onLongPress}
        disabled={!onLongPress}
        accessibilityHint={onLongPress ? 'Mantén presionado para reportar o bloquear' : undefined}
        style={({ pressed }) => [styles.bubble, own ? styles.own : styles.other, pressed && styles.pressed]}
      >
        <AppText color={own ? colors.onLight : colors.text}>{text}</AppText>
      </Pressable>
      {!!time && (
        <AppText variant="caption" color={colors.textMuted} style={[styles.time, own && styles.ownTime]}>
          {time}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { gap: spacing.xs, paddingTop: spacing.xs },
  day: { textAlign: 'center', paddingVertical: spacing.sm },
  bubble: {
    maxWidth: '80%',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.photo,
  },
  own: { alignSelf: 'flex-end', borderBottomRightRadius: spacing.xs, backgroundColor: colors.primary },
  other: { alignSelf: 'flex-start', borderBottomLeftRadius: spacing.xs, backgroundColor: colors.surface },
  pressed: { opacity: 0.75 },
  time: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  ownTime: { textAlign: 'right' },
});
