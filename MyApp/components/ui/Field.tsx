import React from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, radius, spacing, type } from '../../theme';
import AppText from './AppText';

type Props = TextInputProps & {
  label: string;
  /** Oculta la etiqueta a la vista; el lector de pantalla la sigue diciendo. */
  hideLabel?: boolean;
  error?: string;
  hint?: string;
};

/** Campo de texto con etiqueta, ayuda y error. */
export default function Field({ label, hideLabel = false, error, hint, style, multiline, ...props }: Props) {
  const message = error ?? hint;
  useAnnouncement(error);
  return (
    <View style={styles.field}>
      {!hideLabel && <AppText variant="label">{label}</AppText>}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={message}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        {...props}
        style={[styles.input, multiline && styles.multiline, !!error && styles.invalid, style]}
      />
      {!!message && (
        <AppText
          variant="caption"
          color={error ? colors.pink : colors.textMuted}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
        >
          {message}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  input: {
    ...type.body,
    // Con lineHeight, iOS recorta el texto de un TextInput de una línea.
    lineHeight: undefined,
    minHeight: 52,
    paddingHorizontal: spacing.xl - spacing.xs,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  multiline: { minHeight: 104, borderRadius: radius.photo, textAlignVertical: 'top' },
  invalid: { borderColor: colors.pink },
});
