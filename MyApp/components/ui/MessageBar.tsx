import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { spacing } from '../../theme';
import Field from './Field';
import IconButton from './IconButton';

type Props = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sendLabel: string;
  inputTestID?: string;
  sendTestID?: string;
  autoFocus?: boolean;
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
};

/** Campo que crece con el texto y su botón de enviar: chat, preguntas, respuestas y comentarios. */
export default function MessageBar({
  label, placeholder, value, onChangeText, onSend, sendLabel, inputTestID, sendTestID, autoFocus, maxLength, style,
}: Props) {
  return (
    <View style={[styles.bar, style]}>
      <View style={styles.field}>
        <Field
          label={label}
          hideLabel
          placeholder={placeholder}
          value={value}
          onChangeText={onChangeText}
          multiline
          autoFocus={autoFocus}
          maxLength={maxLength}
          // En web un campo de varias líneas empieza con dos.
          rows={Platform.OS === 'web' ? 1 : undefined}
          testID={inputTestID}
          style={styles.input}
        />
      </View>
      <IconButton
        icon="arrow-up"
        variant="primary"
        size={SIZE}
        accessibilityLabel={sendLabel}
        disabled={!value.trim()}
        onPress={onSend}
        testID={sendTestID}
      />
    </View>
  );
}

const SIZE = 52;

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, padding: spacing.md },
  field: { flex: 1 },
  input: { minHeight: SIZE, maxHeight: 120, paddingVertical: 14 },
});
