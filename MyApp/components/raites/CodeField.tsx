import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  value: string;
  length: number;
  onChange: (value: string) => void;
  invalid?: boolean;
  testID?: string;
};

/** Código de un solo uso. Se ve en casillas, pero es un solo campo para el teclado y el lector de pantalla. */
export default function CodeField({ value, length, onChange, invalid = false, testID }: Props) {
  return (
    <View>
      <View style={styles.boxes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, i) => (
          <View
            key={i}
            style={[styles.box, i === value.length && styles.current, invalid && styles.invalid]}
          >
            <AppText variant="title" maxFontSizeMultiplier={1.4}>
              {value[i] ?? ''}
            </AppText>
          </View>
        ))}
      </View>
      <TextInput
        accessibilityLabel={`Código de ${length} dígitos`}
        testID={testID}
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
        caretHidden
        selectionColor="transparent"
        style={[StyleSheet.absoluteFill, styles.input]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: spacing.sm },
  box: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.small,
    backgroundColor: colors.surface,
  },
  current: { borderColor: colors.primary },
  invalid: { borderColor: colors.pink },
  input: { color: 'transparent', textAlign: 'center' },
});
