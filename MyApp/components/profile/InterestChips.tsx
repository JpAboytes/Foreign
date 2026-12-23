import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { INTERESTS, capitalize, normalizeText } from '../../utils/profileOptions';

interface Props {
  selected: string[];
  onChange: (interests: string[]) => void;
  testIDPrefix?: string;
}

// Hay perfiles con «Deportes» y con «deportes»: se tratan como el mismo interés.
const canonical = (interest: string): string =>
  INTERESTS.find((item) => normalizeText(item) === normalizeText(interest)) ?? interest;

/** Intereses como botones; conserva los que el perfil ya tenga aunque no estén en la lista. */
export default function InterestChips({ selected: value, onChange, testIDPrefix = 'interest' }: Props) {
  const selected = [...new Set(value.map(canonical))];
  const options = [...INTERESTS, ...selected.filter((interest) => !INTERESTS.includes(interest))];

  return (
    <View style={styles.container}>
      {options.map((interest) => {
        const active = selected.includes(interest);
        return (
          <TouchableOpacity
            key={interest}
            testID={`${testIDPrefix}-${interest}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() =>
              onChange(active ? selected.filter((item) => item !== interest) : [...selected, interest])
            }
          >
            <Text style={[styles.text, active && styles.textActive]}>{capitalize(interest)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#2a2a2a',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: '#bb86fc', borderColor: '#bb86fc' },
  text: { color: '#eee', fontSize: 14, fontWeight: '600' },
  textActive: { color: '#121212' },
});
