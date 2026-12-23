import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import type { RaiteTrip } from '../../services/raiteTripService';
import { toZoned } from '../../utils/raiteDates';
import AppText from '../ui/AppText';
import Photo from '../ui/Photo';
import RouteLine from '../ui/RouteLine';

const DAY = require('../../assets/images/raite-day.webp');
const NIGHT = require('../../assets/images/raite-night.webp');

type Props = {
  trip: RaiteTrip;
  size?: 'medium' | 'large';
  /** Va arriba de la ilustración. */
  top: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Carretera de día o de noche, según la hora de salida, con la ruta encima. */
export default function RaiteScene({ trip, size = 'medium', top, style }: Props) {
  const { hour } = toZoned(trip.departsAt, trip.departureTz);
  return (
    <Photo source={hour >= 6 && hour < 19 ? DAY : NIGHT} shade rounded="none" style={[styles.scene, style]}>
      <View style={styles.top}>{top}</View>
      <RouteLine from={trip.origin} to={trip.destination} size={size} color={colors.text} />
    </Photo>
  );
}

export function GlassPill({ children }: { children: React.ReactNode }) {
  return <View style={styles.pill}>{children}</View>;
}

export function GlassLabel({ text }: { text: string }) {
  return (
    <View style={[styles.pill, styles.fixed]}>
      <AppText variant="label" style={styles.label}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { minHeight: 260, justifyContent: 'space-between', gap: 96, padding: spacing.xl, paddingTop: spacing.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  pill: {
    flexShrink: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.glass,
  },
  // Los lugares libres se leen siempre completos; el nombre se recorta.
  fixed: { flexShrink: 0 },
  label: { paddingHorizontal: spacing.md },
});
