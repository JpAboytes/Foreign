import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, touchTarget } from '../../theme';

const BACKGROUNDS = {
  plain: undefined,
  /** Sobre una foto. */
  glass: colors.glass,
  primary: colors.primary,
  light: colors.text,
} as const;

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Obligatoria: el botón no tiene texto. Si hay `badge`, dilo aquí. */
  accessibilityLabel: string;
  onPress: () => void;
  variant?: keyof typeof BACKGROUNDS;
  size?: number;
  badge?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export default function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  size = touchTarget,
  badge = false,
  disabled = false,
  testID,
  style,
}: Props) {
  const color = variant === 'primary' || variant === 'light' ? colors.onLight : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, backgroundColor: BACKGROUNDS[variant] },
        { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 },
        style,
      ]}
    >
      <Ionicons name={icon} size={24} color={color} />
      {badge && <View style={styles.badge} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 12,
    height: 12,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: colors.unread,
  },
});
