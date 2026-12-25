import React from 'react';
import { Pressable, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, touchTarget } from '../../theme';
import AppText from './AppText';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
};

/** Filtro en píldora; el elegido va en blanco. */
export default function FilterPill({ label, selected, onPress, icon, onLayout, testID }: Props) {
  const color = selected ? colors.onLight : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [styles.pill, selected && styles.selected, pressed && styles.pressed]}
    >
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <AppText variant="label" color={color} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  label: { flexShrink: 1 },
  selected: { backgroundColor: colors.text },
  pressed: { opacity: 0.75 },
});
