import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Comment } from '../../services/commentService';
import { colors, radius, spacing } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';

type Props = {
  reply: Comment;
  onOpenAuthor: () => void;
  /** Reportar o bloquear; no sale en las respuestas propias. */
  onOpenMenu?: () => void;
};

/** Respuesta a una postal: foto de la persona y su texto en globo. */
export default function ReplyRow({ reply, onOpenAuthor, onOpenMenu }: Props) {
  const { name, photo } = reply.user;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver el perfil de ${name}`}
        onPress={onOpenAuthor}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Avatar name={name} photo={photo} size={44} />
      </Pressable>
      <View style={styles.bubble}>
        <AppText variant="caption" color={colors.textMuted}>
          {name}
        </AppText>
        <AppText>{reply.text}</AppText>
      </View>
      {onOpenMenu && (
        <IconButton icon="ellipsis-horizontal" accessibilityLabel={`Opciones de la respuesta de ${name}`} onPress={onOpenMenu} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  bubble: {
    flexShrink: 1,
    gap: 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.photo,
    borderBottomLeftRadius: spacing.xs,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
});
