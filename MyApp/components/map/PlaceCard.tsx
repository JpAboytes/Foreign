import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MapLocation } from '../../services/mapService';
import { colors, radius, shadows, spacing, touchTarget } from '../../theme';
import type { Coords } from '../../utils/geo';
import { distanceKm } from '../../utils/geo';
import { distanceLabel, placeCategory, ratingLabel } from '../../utils/places';
import AppText from '../ui/AppText';
import Photo from '../ui/Photo';

interface Props {
  place: MapLocation;
  isOwn: boolean;
  /** Con ella la tarjeta dice a qué distancia queda. */
  userLocation: Coords | null;
  onPress: () => void;
}

/** Tarjeta del lugar elegido en el mapa; al tocarla abre el detalle. */
export default function PlaceCard({ place, isOwn, userLocation, onPress }: Props) {
  const rating = ratingLabel(place.rating);
  const category = placeCategory(place.type);
  const author = isOwn ? 'Lo agregaste tú' : place.author && `Lo recomienda ${place.author.name}`;
  const detail = [userLocation && distanceLabel(distanceKm(userLocation, place.geoPoint)), author]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <>
      <View style={styles.top}>
        <View style={styles.pill}>
          <Ionicons name={category.icon} size={16} color={colors.text} />
          <AppText variant="label">{category.label}</AppText>
        </View>
        {rating && (
          <View style={styles.pill}>
            <Ionicons name="star" size={16} color={colors.star} />
            <AppText variant="label">{rating}</AppText>
          </View>
        )}
      </View>
      <View style={styles.bottom}>
        <View style={styles.text}>
          <AppText variant="title" numberOfLines={1}>{place.title}</AppText>
          {!!detail && <AppText variant="detail" numberOfLines={2}>{detail}</AppText>}
        </View>
        <View style={styles.arrow}>
          <Ionicons name="arrow-forward" size={22} color={colors.onLight} />
        </View>
      </View>
    </>
  );

  return (
    <Pressable
      testID="map-place-card"
      accessibilityRole="button"
      accessibilityLabel={['Ver el detalle de ' + place.title, category.label, rating && `calificación ${rating}`, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
    >
      {place.imageUrl ? (
        <Photo source={place.imageUrl} shade rounded="card" style={styles.content}>{content}</Photo>
      ) : (
        <View style={[styles.content, styles.noPhoto]}>{content}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, borderRadius: radius.card, boxShadow: shadows.floating },
  pressed: { opacity: 0.85 },
  content: { minHeight: 200, justifyContent: 'space-between', gap: spacing.md, padding: spacing.lg },
  noPhoto: { minHeight: 148, borderRadius: radius.card, backgroundColor: colors.wine },
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.glass,
  },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1 },
  arrow: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.text,
  },
});
