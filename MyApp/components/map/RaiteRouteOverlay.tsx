import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker, Polyline, LatLng } from 'react-native-maps';
import { colors, radius } from '../../theme';

type Props = { from: LatLng; to: LatLng };

const CENTER = { x: 0.5, y: 0.5 };

/** Ruta de un raite: sale del punto morado y llega al rosa. */
export default function RaiteRouteOverlay({ from, to }: Props) {
  return (
    <>
      <Polyline coordinates={[from, to]} strokeColor={colors.primary} strokeWidth={4} lineDashPattern={[2, 8]} lineCap="round" lineJoin="round" />
      <Marker coordinate={from} anchor={CENTER} title="Salida">
        <View style={[styles.point, { backgroundColor: colors.primary }]} />
      </Marker>
      <Marker coordinate={to} anchor={CENTER} title="Destino">
        <View style={[styles.point, { backgroundColor: colors.pink }]} />
      </Marker>
    </>
  );
}

const styles = StyleSheet.create({
  point: { width: 20, height: 20, borderWidth: 3, borderColor: colors.text, borderRadius: radius.full },
});
