import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors, radius, spacing, touchTarget } from '../../theme';
import AppText from './AppText';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
};

/** Filtro en píldora; el elegido va en blanco. */
export default function FilterPill({ label, selected, onPress, testID }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, selected && styles.selected, pressed && styles.pressed]}
    >
      <AppText variant="label" color={selected ? colors.onLight : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.text },
  pressed: { opacity: 0.75 },
});
