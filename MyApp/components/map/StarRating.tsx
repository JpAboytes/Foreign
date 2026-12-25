import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, touchTarget } from '../../theme';

interface Props {
  value: number;
  onChange: (stars: number) => void;
}

export default function StarRating({ value, onChange }: Props) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => {
        const selected = value >= star;
        return (
          <Pressable
            key={star}
            testID={`stars-${star}`}
            accessibilityRole="button"
            accessibilityLabel={`Calificar con ${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
            accessibilityState={{ selected }}
            style={styles.star}
            onPress={() => onChange(star)}
          >
            <Ionicons name={selected ? 'star' : 'star-outline'} size={32} color={selected ? colors.star : colors.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  star: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
});
