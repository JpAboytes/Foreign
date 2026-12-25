import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import { colors, radius } from '../../theme';
import type { Coords } from '../../utils/geo';

/** Punto que marca dónde estás. */
export default function UserMarker({ coordinate }: { coordinate: Coords }) {
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} title="Tú">
      <View style={styles.halo}>
        <View style={styles.dot} />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.glass,
  },
  dot: {
    width: 20,
    height: 20,
    borderWidth: 3,
    borderColor: colors.text,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});
