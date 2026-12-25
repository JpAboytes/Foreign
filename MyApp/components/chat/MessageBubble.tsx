import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';

type Props = {
  text: string;
  own: boolean;
  /** Hora, solo en el último mensaje de un grupo. */
  time?: string;
  /** Día, solo en el primer mensaje de cada día. */
  day?: string;
  /** En un grupo, quién escribe. El nombre va en su primer mensaje seguido y la foto en el último. */
  author?: { name: string; photo?: string; first: boolean; last: boolean };
  /** Solo en mensajes ajenos: reportar o bloquear. */
  onLongPress?: () => void;
};

export default function MessageBubble({ text, own, time, day, author, onLongPress }: Props) {
  return (
    <View style={styles.message}>
      {!!day && (
        <AppText variant="caption" color={colors.textMuted} style={styles.day}>
          {day}
        </AppText>
      )}
      <View style={styles.row}>
        {author &&
          (author.last ? (
            <Avatar name={author.name} photo={author.photo} size={AUTHOR_PHOTO} />
          ) : (
            <View style={styles.photoSpace} />
          ))}
        <Pressable
          onLongPress={onLongPress}
          disabled={!onLongPress}
          accessibilityLabel={author ? `${author.name}: ${text}` : undefined}
          accessibilityHint={onLongPress ? 'Mantén presionado para reportar o bloquear' : undefined}
          style={({ pressed }) => [styles.bubble, own ? styles.own : styles.other, pressed && styles.pressed]}
        >
          {author?.first && (
            <AppText variant="caption" color={colors.textMuted}>
              {author.name}
            </AppText>
          )}
          <AppText color={own ? colors.onLight : colors.text}>{text}</AppText>
        </Pressable>
      </View>
      {!!time && (
        <AppText variant="caption" color={colors.textMuted} style={[styles.time, own && styles.ownTime, author && styles.authorTime]}>
          {time}
        </AppText>
      )}
    </View>
  );
}

const AUTHOR_PHOTO = 32;

const styles = StyleSheet.create({
  message: { gap: spacing.xs, paddingTop: spacing.xs },
  day: { textAlign: 'center', paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  photoSpace: { width: AUTHOR_PHOTO },
  bubble: {
    maxWidth: '80%',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.photo,
  },
  own: { marginLeft: 'auto', borderBottomRightRadius: spacing.xs, backgroundColor: colors.primary },
  other: { borderBottomLeftRadius: spacing.xs, backgroundColor: colors.surface },
  pressed: { opacity: 0.75 },
  time: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  ownTime: { textAlign: 'right' },
  authorTime: { marginLeft: AUTHOR_PHOTO + spacing.sm },
});
