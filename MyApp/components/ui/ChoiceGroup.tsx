import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import AppText from './AppText';
import FilterPill from './FilterPill';

type Props<T extends string | number> = {
  label: string;
  options: readonly { value: T; label: string }[];
  isSelected: (value: T) => boolean;
  onPress: (value: T) => void;
  /** Dentro de una hoja o tarjeta. */
  raised?: boolean;
  testID?: string;
};

/** Pregunta con sus opciones en píldoras; las que no caben pasan al siguiente renglón. */
export default function ChoiceGroup<T extends string | number>({ label, options, isSelected, onPress, raised, testID }: Props<T>) {
  return (
    <View style={styles.group}>
      <AppText variant="label" accessibilityRole="header">
        {label}
      </AppText>
      <View style={styles.options}>
        {options.map((option) => (
          <FilterPill
            key={option.value}
            label={option.label}
            selected={isSelected(option.value)}
            onPress={() => onPress(option.value)}
            raised={raised}
            testID={testID && `${testID}-${option.value}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
