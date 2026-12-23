import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { MapLocation } from '../../services/mapService';
import { placeCategory, ratingLabel } from '../../utils/places';

interface Props {
  place: MapLocation;
  isOwn: boolean;
  onPress: () => void;
}

/** Tarjeta del lugar elegido en el mapa; al tocarla abre el detalle. */
export default function PlaceCard({ place, isOwn, onPress }: Props) {
  const rating = ratingLabel(place.rating);
  const author = isOwn ? 'Lo agregaste tú' : place.author && `Recomendado por ${place.author.name}`;

  return (
    <TouchableOpacity
      testID="map-place-card"
      accessibilityRole="button"
      accessibilityLabel={`Ver el detalle de ${place.title}`}
      style={styles.card}
      onPress={onPress}
    >
      {place.imageUrl ? (
        <Image cachePolicy="memory-disk" transition={200} source={{ uri: place.imageUrl }} style={styles.image} contentFit="cover" />
      ) : (
        <View style={[styles.image, styles.noImage]}>
          <Ionicons name="location" size={26} color="#bb86fc" />
        </View>
      )}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{place.title}</Text>
        <Text style={styles.info} numberOfLines={1}>
          {rating ? `★ ${rating} · ` : ''}{placeCategory(place.type).label}
        </Text>
        {!!author && <Text style={styles.author} numberOfLines={1}>{author}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={20} color="#aaa" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#1e1e1e',
    borderWidth: 1,
    borderColor: '#333',
  },
  image: { width: 60, height: 60, borderRadius: 10 },
  noImage: { backgroundColor: '#2a2a2a', alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, marginHorizontal: 12 },
  title: { color: '#fff', fontSize: 16, fontWeight: '700' },
  info: { color: '#ddd', fontSize: 14, marginTop: 2 },
  author: { color: '#aaa', fontSize: 13, marginTop: 2 },
});
