import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  value: number;
  onChange: (stars: number) => void;
}

export default function StarRating({ value, onChange }: Props) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          testID={`stars-${star}`}
          accessibilityRole="button"
          accessibilityLabel={`Calificar con ${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
          accessibilityState={{ selected: value >= star }}
          style={styles.star}
          onPress={() => onChange(star)}
        >
          <Ionicons name={value >= star ? 'star' : 'star-outline'} size={30} color={value >= star ? '#FFD700' : '#888'} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  star: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
