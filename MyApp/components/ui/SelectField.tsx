import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, radius, spacing, type } from '../../theme';
import AppText from './AppText';
import Button from './Button';
import Sheet from './Sheet';

type Props = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  hideLabel?: boolean;
  error?: string;
  testID?: string;
};

/** Elegir de una lista: rueda en una hoja en iPhone, lista desplegable en Android. */
export default function SelectField({ label, value, options, onChange, icon, hideLabel, error, testID }: Props) {
  const [open, setOpen] = useState(false);
  useAnnouncement(error);
  const selected = options.find((option) => option.value === value)?.label ?? '';

  const items = options.map((option) => (
    <Picker.Item
      key={option.value}
      label={option.label}
      value={option.value}
      color={Platform.OS === 'web' ? undefined : colors.text}
      style={Platform.OS === 'android' ? styles.androidItem : undefined}
    />
  ));

  return (
    <View style={styles.field}>
      {!hideLabel && <AppText variant="label">{label}</AppText>}
      {Platform.OS === 'ios' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${selected}`}
          accessibilityHint={error}
          testID={testID}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.box, styles.row, !!error && styles.invalid, pressed && styles.pressed]}
        >
          {icon && <Ionicons name={icon} size={18} color={colors.primary} />}
          <AppText style={styles.value}>{selected}</AppText>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </Pressable>
      ) : (
        <View style={[styles.box, !!error && styles.invalid]}>
          <Picker
            accessibilityLabel={`${label}: ${selected}`}
            testID={testID}
            selectedValue={value}
            onValueChange={onChange}
            dropdownIconColor={colors.textMuted}
            prompt={label}
            style={styles.picker}
          >
            {items}
          </Picker>
        </View>
      )}
      {!!error && (
        <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
      {Platform.OS === 'ios' && (
        <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
          <Picker accessibilityLabel={label} selectedValue={value} onValueChange={onChange} itemStyle={styles.wheelItem}>
            {items}
          </Picker>
          <Button title="Listo" size="large" onPress={() => setOpen(false)} />
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  box: {
    minHeight: 52,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surface,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  value: { flex: 1 },
  invalid: { borderColor: colors.pink },
  pressed: { opacity: 0.75 },
  picker: {
    ...type.body,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderWidth: 0,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  androidItem: { backgroundColor: colors.surface, color: colors.text },
  wheelItem: { color: colors.text },
});
