import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import DottedLine from './DottedLine';

/** Tarjeta redondeada. El contenido pone su propio relleno para que las fotos lleguen al borde. */
export default function Card({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.card, style]} />;
}

type PerforationProps = {
  /** Color de lo que hay detrás de la tarjeta: las muescas se pintan con él. */
  background?: string;
};

/** Corte de boleto: línea punteada con una muesca a cada lado. Va directo dentro de `Card`. */
export function Perforation({ background = colors.background }: PerforationProps) {
  return (
    <View style={styles.perforation}>
      <View style={[styles.notch, styles.left, { backgroundColor: background }]} />
      <DottedLine color={colors.textMuted} />
      <View style={[styles.notch, styles.right, { backgroundColor: background }]} />
    </View>
  );
}

const NOTCH = 28;

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: radius.card, backgroundColor: colors.surface },
  perforation: { height: NOTCH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl },
  notch: { position: 'absolute', width: NOTCH, height: NOTCH, borderRadius: radius.full },
  left: { left: -NOTCH / 2 },
  right: { right: -NOTCH / 2 },
});
