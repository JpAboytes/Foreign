import React from 'react';
import { StyleSheet, View } from 'react-native';
import Chip from '../common/Chip';
import { INTERESTS, canonicalInterests, capitalize } from '../../utils/profileOptions';

interface Props {
  selected: string[];
  onChange: (interests: string[]) => void;
  testIDPrefix?: string;
}

/** Intereses como botones; conserva los que el perfil ya tenga aunque no estén en la lista. */
export default function InterestChips({ selected: value, onChange, testIDPrefix = 'interest' }: Props) {
  const selected = canonicalInterests(value);
  const options = [...INTERESTS, ...selected.filter((interest) => !INTERESTS.includes(interest))];

  return (
    <View style={styles.container}>
      {options.map((interest) => {
        const active = selected.includes(interest);
        return (
          <Chip
            key={interest}
            testID={`${testIDPrefix}-${interest}`}
            label={capitalize(interest)}
            selected={active}
            onPress={() =>
              onChange(active ? selected.filter((item) => item !== interest) : [...selected, interest])
            }
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
});
