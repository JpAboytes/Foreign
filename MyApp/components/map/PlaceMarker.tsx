import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Marker } from 'react-native-maps';
import type { MapLocation } from '../../services/mapService';
import { colors, radius } from '../../theme';
import { placeCategory } from '../../utils/places';

type Props = {
  place: MapLocation;
  selected: boolean;
  onPress: () => void;
};

const SIZE = 52;
const SELECTED_SIZE = 84;

/** Lugar en el mapa: su foto en un círculo, o el icono de su categoría si no tiene. */
export default function PlaceMarker({ place, selected, onPress }: Props) {
  // El mapa vuelve a dibujar el marcador hasta que carga la foto o cambia de tamaño, y luego lo deja
  // quieto: con muchos lugares, redibujarlos siempre es caro.
  const [loaded, setLoaded] = useState(!place.imageUrl);
  const [tracksViewChanges, setTracksViewChanges] = useState(true);
  useEffect(() => {
    if (!loaded) return;
    setTracksViewChanges(true);
    const timer = setTimeout(() => setTracksViewChanges(false), 500);
    return () => clearTimeout(timer);
  }, [loaded, selected]);

  const side = selected ? SELECTED_SIZE : SIZE;

  return (
    <Marker
      tracksViewChanges={tracksViewChanges}
      coordinate={place.geoPoint}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 1 : 0}
      title={place.title}
      onPress={onPress}
    >
      <View style={[styles.circle, { width: side, height: side }, selected && styles.selected]}>
        {place.imageUrl ? (
          <Image
            cachePolicy="memory-disk"
            source={{ uri: place.imageUrl }}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            style={styles.photo}
            contentFit="cover"
          />
        ) : (
          <Ionicons name={placeCategory(place.type).icon} size={selected ? 34 : 22} color={colors.text} />
        )}
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  circle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.text,
    borderRadius: radius.full,
    backgroundColor: colors.wine,
  },
  selected: { borderColor: colors.primary },
  photo: { width: '100%', height: '100%' },
});
