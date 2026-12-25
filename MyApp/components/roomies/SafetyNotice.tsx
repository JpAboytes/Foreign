import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import InfoRow from './InfoRow';

/** Aviso contra fraudes; va en el detalle de todos los anuncios. */
export default function SafetyNotice() {
  return (
    <View style={styles.notice} testID="roomie-safety">
      <InfoRow
        icon="shield-checkmark-outline"
        color={colors.text}
        title="Antes de pagar"
        text="Visita el lugar, no deposites para “apartar” y desconfía de precios muy bajos o de quien te apure. Foreign no verifica los anuncios."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { padding: spacing.xl, borderRadius: radius.card, backgroundColor: colors.surface },
});
