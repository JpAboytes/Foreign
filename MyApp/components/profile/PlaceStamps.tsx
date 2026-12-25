import React from 'react';
import { FlatList, StyleSheet } from 'react-native';
import type { MapLocation } from '../../services/mapService';
import { colors, spacing } from '../../theme';
import { placeCategory } from '../../utils/places';
import Stamp from '../ui/Stamp';

/** Un sello por cada lugar que la persona agregó al mapa. */
export default function PlaceStamps({ places }: { places: MapLocation[] }) {
  if (places.length === 0) return null;
  return (
    <FlatList
      testID="profile-stamps"
      horizontal
      showsHorizontalScrollIndicator={false}
      data={places}
      keyExtractor={(place) => place.id}
      renderItem={({ item, index }) => (
        <Stamp
          title={item.title}
          icon={placeCategory(item.type).icon}
          color={index % 2 === 0 ? colors.primary : colors.text}
          size={104}
        />
      )}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  // Los sellos van girados: el margen de arriba y abajo evita que se corten.
  list: { gap: spacing.lg, paddingHorizontal: spacing.xl, paddingVertical: spacing.xs },
});
