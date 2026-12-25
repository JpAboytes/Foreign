import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing } from '../../theme';
import { useHometownRaite } from '../../hooks/useHometownRaite';
import { raitesEnabled } from '../../utils/features';
import RouteStop from '../ui/RouteStop';
import RaiteCard from './RaiteCard';

type Props = { userId: string | null | undefined; home: string | undefined };

/** Parada de Inicio «Hay raite a tu tierra». No ocupa lugar si no hay raite o falta verificar el correo. */
export default function HometownRaite({ userId, home }: Props) {
  const router = useRouter();
  const trip = useHometownRaite(userId, home, raitesEnabled());
  if (!trip) return null;
  return (
    <View style={styles.stop} testID="home-raite">
      <RouteStop title="Hay raite a tu tierra" active last>
        <RaiteCard
          trip={trip}
          testID="home-raite-card"
          onPress={() => router.push({ pathname: '/extra/raiteDetail', params: { raiteId: trip.id } })}
        />
      </RouteStop>
    </View>
  );
}

const styles = StyleSheet.create({ stop: { paddingBottom: spacing.xl } });
