import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing, touchTarget } from '../../theme';
import type { RaiteTrip } from '../../services/raiteTripService';
import { formatDeparture } from '../../utils/raiteDates';
import { seatsLabel } from '../../utils/raiteMessages';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Card, { Perforation } from '../ui/Card';
import RaiteScene, { GlassLabel, GlassPill } from './RaiteScene';

type Props = {
  trip: RaiteTrip;
  /** Estado de mi lugar o de mi raite; sin él se muestran los lugares libres. */
  tag?: string;
  mine?: boolean;
  onPress: () => void;
  testID?: string;
};

/** Boleto de un raite. Se lee y se toca como una sola pieza. */
export default function RaiteCard({ trip, tag, mine = false, onPress, testID }: Props) {
  const label = tag ?? seatsLabel(trip.seats - trip.seatsTaken);
  const driver = mine ? 'manejas tú' : `conduce ${trip.driver.name}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        `${trip.origin} a ${trip.destination}, ` +
        `${formatDeparture(trip.departsAt, trip.departureTz, true).toLowerCase()}, ${label}, ${driver}`
      }
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {/* TalkBack lee la etiqueta del boleto; sin esto se detiene otra vez en lo de adentro. */}
      <Card importantForAccessibility="no-hide-descendants">
        <RaiteScene
          trip={trip}
          top={
            <>
              <GlassPill>
                <Avatar name={trip.driver.name} photo={trip.driver.photo} size={32} />
                <AppText variant="label" numberOfLines={1} style={styles.driver}>
                  {mine ? 'Manejas tú' : trip.driver.name}
                </AppText>
              </GlassPill>
              <GlassLabel text={label} />
            </>
          }
        />
        <Perforation />
        <View style={styles.footer}>
          <AppText variant="label" style={styles.date}>
            {formatDeparture(trip.departsAt, trip.departureTz)}
          </AppText>
          <View style={styles.action}>
            <AppText variant="label" color={colors.onLight}>
              Ver raite
            </AppText>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  driver: { flexShrink: 1, paddingRight: spacing.md },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  date: { flexShrink: 1 },
  action: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});
