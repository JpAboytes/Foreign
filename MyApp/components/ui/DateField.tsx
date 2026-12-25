import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, spacing } from '../../theme';
import { daysInMonth, monthOptions, withMonth } from '../../utils/dateOnly';
import AppText from './AppText';
import SelectField from './SelectField';

type Props = {
  label: string;
  /** `AAAA-MM-DD` */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Texto de «sin fecha», p. ej. «Cualquier fecha». */
  emptyLabel: string;
  error?: string;
  testID?: string;
};

/** Fecha en dos listas, mes y día. */
export default function DateField({ label, value, onChange, emptyLabel, error, testID }: Props) {
  useAnnouncement(error);
  const month = value?.slice(0, 7) ?? '';
  const days = value
    ? Array.from({ length: daysInMonth(month) }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        return { value: day, label: String(i + 1) };
      })
    : [];

  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.columns}>
        <View style={styles.month}>
          <SelectField
            hideLabel
            label={`${label}, mes`}
            icon="calendar-outline"
            value={month}
            options={[{ value: '', label: emptyLabel }, ...monthOptions(value)]}
            onChange={(next) => onChange(next ? withMonth(value, next) : null)}
            testID={testID && `${testID}-month`}
          />
        </View>
        {value && (
          <View style={styles.day}>
            <SelectField
              hideLabel
              label={`${label}, día`}
              value={value.slice(8)}
              options={days}
              onChange={(day) => onChange(`${month}-${day}`)}
              testID={testID && `${testID}-day`}
            />
          </View>
        )}
      </View>
      {!!error && (
        <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  month: { flexGrow: 2, flexBasis: 180 },
  day: { flexGrow: 1, flexBasis: 100 },
});
