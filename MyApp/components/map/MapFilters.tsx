import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Chip from '../common/Chip';
import type { useMapFilters } from '../../hooks/useMapFilters';
import { PLACE_CATEGORIES, PLACE_SCOPES } from '../../utils/places';

export default function MapFilters({
  scope,
  setScope,
  category,
  setCategory,
}: ReturnType<typeof useMapFilters>) {
  return (
    <View style={styles.container} pointerEvents="box-none">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {PLACE_SCOPES.map(({ id, label }) => (
          <Chip key={id} testID={`map-scope-${id}`} label={label} selected={scope === id} onPress={() => setScope(id)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip testID="map-category-all" label="Todo" selected={!category} onPress={() => setCategory(null)} />
        {PLACE_CATEGORIES.map(({ id, label }) => (
          <Chip
            key={id}
            testID={`map-category-${id}`}
            label={label}
            selected={category === id}
            onPress={() => setCategory(id)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: { gap: 8, paddingHorizontal: 16 },
});
