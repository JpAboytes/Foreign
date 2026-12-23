import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, touchTarget } from '../../theme';
import Field from './Field';
import IconButton from './IconButton';

type Props = {
  /** Qué se busca; lo dice el lector de pantalla. */
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  testID?: string;
};

/** Buscador en píldora con botón para borrar. */
export default function SearchField({ label, value, onChangeText, ...props }: Props) {
  return (
    <View>
      <Field
        {...props}
        label={label}
        hideLabel
        value={value}
        onChangeText={onChangeText}
        returnKeyType="search"
        // Buscan nombres y siglas: el corrector los cambia.
        autoCorrect={false}
        style={styles.input}
      />
      <Ionicons name="search" size={20} color={colors.textMuted} style={styles.icon} />
      {value.length > 0 && (
        <IconButton
          icon="close"
          accessibilityLabel="Borrar búsqueda"
          onPress={() => onChangeText('')}
          style={styles.clear}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { paddingLeft: spacing.lg + 20 + spacing.md, paddingRight: spacing.xs + touchTarget },
  icon: { position: 'absolute', left: spacing.lg, top: spacing.lg, pointerEvents: 'none' },
  clear: { position: 'absolute', right: spacing.xs, top: spacing.xs },
});
