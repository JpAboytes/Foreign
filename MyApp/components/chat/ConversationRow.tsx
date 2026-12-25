import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Person from '../ui/Person';

type Props = {
  name: string;
  photo?: string;
  /** En lugar de la foto, p. ej. la ilustración de un plan. */
  picture?: React.ReactNode;
  message: string;
  time?: string;
  unread?: number;
  onPress: () => void;
  testID?: string;
};

/** Una conversación en la lista de mensajes; las que tienen mensajes nuevos resaltan. */
export default function ConversationRow({ name, photo, picture, message, time, unread = 0, onPress, testID }: Props) {
  const unreadText = unread > 9 ? '9+' : String(unread);
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.row, unread > 0 && styles.unread, pressed && styles.pressed]}
    >
      <Person name={name} photo={photo} picture={picture} detail={message} detailLines={1} size={48} style={styles.person} />
      <View style={styles.side}>
        {!!time && (
          <AppText variant="caption" color={colors.textMuted}>
            {time}
          </AppText>
        )}
        {unread > 0 && (
          <View style={styles.count}>
            <AppText
              variant="label"
              color={colors.onLight}
              accessibilityLabel={unread === 1 ? '1 mensaje sin leer' : `${unreadText} mensajes sin leer`}
            >
              {unreadText}
            </AppText>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  unread: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.75 },
  person: { flex: 1 },
  side: { alignItems: 'flex-end', gap: spacing.xs },
  count: {
    minWidth: 26,
    minHeight: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});
