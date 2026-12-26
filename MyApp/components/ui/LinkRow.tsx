import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  text?: string;
  /** `bad` pinta el icono de rosa: algo que hay que atender. */
  tone?: 'default' | 'bad';
  onPress: () => void;
  accessibilityHint?: string;
  testID?: string;
};

/** Fila que abre otra pantalla: icono, título, una línea de ayuda y flecha. */
export default function LinkRow({ icon, title, text, tone = 'default', onPress, accessibilityHint, testID }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={24} color={tone === 'bad' ? colors.pink : colors.primary} />
      <View style={styles.texts}>
        <AppText variant="label">{title}</AppText>
        {!!text && (
          <AppText variant="caption" color={colors.textMuted}>
            {text}
          </AppText>
        )}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  texts: { flex: 1, gap: spacing.xs },
  pressed: { opacity: 0.75 },
});
