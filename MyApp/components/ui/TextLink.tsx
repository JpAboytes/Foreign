import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors, spacing, touchTarget } from '../../theme';
import AppText from './AppText';

type Props = {
  title: string;
  onPress: () => void;
  /** `link` si abre una página web. */
  role?: 'button' | 'link';
  disabled?: boolean;
  /** Si el texto solo no basta para el lector de pantalla. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Acción secundaria escrita como texto morado. */
export default function TextLink({ title, onPress, role = 'button', disabled = false, accessibilityLabel, testID }: Props) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.link, (pressed || disabled) && styles.dim]}
    >
      <AppText variant="label" color={colors.primary} style={styles.text}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: touchTarget, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.md },
  dim: { opacity: 0.6 },
  text: { textAlign: 'center' },
});
