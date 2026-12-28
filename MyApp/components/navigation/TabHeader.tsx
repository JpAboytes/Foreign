import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, touchTarget } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Glass from '../ui/Glass';
import IconButton from '../ui/IconButton';

type Props = {
  title: string;
  subtitle?: string;
  profile: { name?: string; photo?: string } | null;
  hasUnread: boolean;
  onOpenMessages: () => void;
  onOpenNotifications: () => void;
  onOpenMenu: () => void;
  /** Píldora de vidrio sobre el contenido, con la pestaña en `headerTransparent`. */
  floating?: { target: React.ComponentProps<typeof Glass>['target'] };
};

/** Encabezado de las pestañas: sección, mensajes, notificaciones y tu foto, que abre el menú. */
export default function TabHeader({
  title, subtitle, profile, hasUnread, onOpenMessages, onOpenNotifications, onOpenMenu, floating,
}: Props) {
  const { top } = useSafeAreaInsets();
  // La píldora conserva el alto que tuvo con fecha: al bajar no brinca.
  const [pillHeight, setPillHeight] = useState(MIN_PILL_HEIGHT);
  const content = (
    <>
      <View style={styles.title}>
        <AppText variant={floating ? 'headline' : 'title'} accessibilityRole="header" numberOfLines={2}>
          {title}
        </AppText>
        {!!subtitle && (
          <AppText variant="detail" color={floating ? colors.text : colors.textMuted}>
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
    </>
  );

  if (floating) {
    return (
      <View pointerEvents="box-none" style={[styles.floatingArea, { paddingTop: top + spacing.sm }]}>
        <View
          style={[styles.pill, { minHeight: pillHeight }]}
          onLayout={({ nativeEvent }) => setPillHeight((tallest) => Math.max(tallest, nativeEvent.layout.height))}
        >
          <Glass target={floating.target} rounded="card" />
          {content}
        </View>
      </View>
    );
  }
  return <View style={[styles.header, { paddingTop: top + spacing.sm }]}>{content}</View>;
}

const MIN_PILL_HEIGHT = 60;

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.xl,
    paddingRight: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  floatingArea: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingLeft: spacing.xl - spacing.xs,
    paddingRight: spacing.sm,
    borderRadius: radius.card,
  },
  title: { flex: 1 },
  menu: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
