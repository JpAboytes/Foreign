import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tabs } from 'expo-router';
import { colors, radius, spacing } from '../../theme';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const PILL_HEIGHT = 64;

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/**
 * Barra de abajo en píldora. Ocupa su propio espacio, así que no tapa el final de las pantallas.
 * Las que quieran contenido detrás ponen `tabBarStyle: { position: 'absolute' }` y dejan su propio margen.
 */
export default function PillTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  if (keyboardVisible) return null;

  const focusedOptions = descriptors[state.routes[state.index].key].options;
  const floating = StyleSheet.flatten(focusedOptions.tabBarStyle as object | undefined) as { position?: string } | undefined;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.area,
        { paddingBottom: Math.max(bottom, spacing.md) },
        floating?.position === 'absolute' ? styles.floating : styles.docked,
      ]}
    >
      <View style={styles.pill} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          // expo-router marca así las pestañas con `href: null` (las que un invitado no ve).
          const itemStyle = StyleSheet.flatten(options.tabBarItemStyle as object | undefined) as { display?: string } | undefined;
          if (itemStyle?.display === 'none') return null;

          const focused = state.index === index;
          const label = options.title ?? route.name;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarBadge != null ? `${label}, tienes algo nuevo` : label}
              accessibilityState={{ selected: focused }}
              testID={options.tabBarButtonTestID}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.tab, focused && styles.tabActive, pressed && styles.pressed]}
            >
              {options.tabBarIcon?.({ focused, color: focused ? colors.onLight : colors.textMuted, size: 24 })}
              {options.tabBarBadge != null && <View style={styles.badge} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: 'center', paddingTop: spacing.sm, paddingHorizontal: spacing.lg },
  docked: { backgroundColor: colors.background },
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  pill: {
    width: '100%',
    maxWidth: 340,
    height: PILL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
  },
  tab: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  tabActive: { backgroundColor: colors.primary },
  pressed: { opacity: 0.75 },
  badge: {
    position: 'absolute',
    top: 10,
    right: 14,
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: colors.pink,
  },
});
