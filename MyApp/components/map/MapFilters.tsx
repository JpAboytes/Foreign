import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { useMapFilters } from '../../hooks/useMapFilters';
import { spacing } from '../../theme';
import { PLACE_CATEGORIES, PLACE_SCOPES } from '../../utils/places';
import FilterPill from '../ui/FilterPill';

type Props = ReturnType<typeof useMapFilters> & {
  /** Botón fijo a la derecha del primer renglón. */
  action?: React.ReactNode;
};

export default function MapFilters({ scope, setScope, category, setCategory, action }: Props) {
  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.first} pointerEvents="box-none">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
          {PLACE_SCOPES.map(({ id, label }) => (
            <FilterPill key={id} testID={`map-scope-${id}`} label={label} selected={scope === id} onPress={() => setScope(id)} />
          ))}
        </ScrollView>
        {action}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <FilterPill testID="map-category-all" label="Todo" selected={!category} onPress={() => setCategory(null)} />
        {PLACE_CATEGORIES.map(({ id, label }) => (
          <FilterPill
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
  container: { gap: spacing.sm },
  first: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.lg },
  scroll: { flex: 1 },
  row: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
});
