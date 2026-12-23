import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}

/** Opción redonda que se enciende al elegirla. */
export default function Chip({ label, selected, onPress, testID }: Props) {
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.selected]}
      onPress={onPress}
    >
      <Text style={[styles.text, selected && styles.selectedText]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#2a2a2a',
    justifyContent: 'center',
  },
  selected: { backgroundColor: '#bb86fc', borderColor: '#bb86fc' },
  text: { color: '#eee', fontSize: 14, fontWeight: '600' },
  selectedText: { color: '#121212' },
});
