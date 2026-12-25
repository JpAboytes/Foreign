import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, touchTarget } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';

type Props = {
  title: string;
  subtitle?: string;
  profile: { name?: string; photo?: string } | null;
  hasUnread: boolean;
  onOpenMessages: () => void;
  onOpenNotifications: () => void;
  onOpenMenu: () => void;
};

/** Encabezado de las pestañas: sección, mensajes, notificaciones y tu foto, que abre el menú. */
export default function TabHeader({
  title, subtitle, profile, hasUnread, onOpenMessages, onOpenNotifications, onOpenMenu,
}: Props) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: top + spacing.sm }]}>
      <View style={styles.title}>
        <AppText variant="title" accessibilityRole="header" numberOfLines={2}>
          {title}
        </AppText>
        {!!subtitle && (
          <AppText variant="detail" color={colors.textMuted}>
            {subtitle}
          </AppText>
        )}
      </View>
      <IconButton icon="chatbubble-outline" accessibilityLabel="Mensajes" testID="header-messages" onPress={onOpenMessages} />
      <IconButton
        icon="notifications-outline"
        accessibilityLabel={hasUnread ? 'Notificaciones, tienes nuevas' : 'Notificaciones'}
        badge={hasUnread}
        testID="header-notifications"
        onPress={onOpenNotifications}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir menú"
        testID="drawer-open"
        onPress={onOpenMenu}
        style={({ pressed }) => [styles.menu, pressed && styles.pressed]}
      >
        <Avatar name={profile?.name || 'Foreign'} photo={profile?.photo} size={40} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.xl,
    paddingRight: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  title: { flex: 1 },
  menu: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
