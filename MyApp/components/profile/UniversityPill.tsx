import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
};

/** Insignia del perfil, sobre la foto. A diferencia de `Tag`, se puede tocar. */
export default function UniversityPill({ icon, color = colors.text, label, accessibilityLabel, onPress, testID }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={color} />
      <AppText variant="label" style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    // En Android lo que se toca mide al menos 48.
    minHeight: touchTarget + spacing.xs,
    paddingHorizontal: spacing.lg - spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.glass,
  },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
