import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, radius, spacing, touchTarget } from '../../theme';
import AppText from './AppText';

const VARIANTS = {
  primary: { backgroundColor: colors.primary, color: colors.onLight },
  secondary: { backgroundColor: colors.surfaceRaised, color: colors.text },
  /** Flotando sobre fotos o tarjetas que ya tienen botones morados. */
  light: { backgroundColor: colors.text, color: colors.onLight },
  /** Sobre el papel claro de una postal. */
  dark: { backgroundColor: colors.background, color: colors.text },
} as const;

type Props = {
  title: string;
  onPress: () => void;
  variant?: keyof typeof VARIANTS;
  /** `large` ocupa el ancho y es más alto: para la acción final de una pantalla. */
  size?: 'medium' | 'large';
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export default function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  icon,
  loading = false,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: Props) {
  const { backgroundColor, color } = VARIANTS[variant];
  const inactive = disabled || loading;

  const handlePress = () => {
    if (variant === 'primary') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      testID={testID}
      disabled={inactive}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.base,
        size === 'large' && styles.large,
        { backgroundColor, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={color} />}
          <AppText variant="label" color={color} style={styles.title}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl - spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  large: { minHeight: 56, alignSelf: 'stretch' },
  title: { flexShrink: 1, textAlign: 'center' },
});
