import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';
import DottedLine from './DottedLine';

type Props = {
  title: string;
  /** Punto relleno: lo más reciente de la ruta. */
  active?: boolean;
  /** La última parada no dibuja la línea hacia abajo. */
  last?: boolean;
  children?: React.ReactNode;
};

/** Parada del itinerario: punto y línea punteada a la izquierda, contenido a la derecha. */
export default function RouteStop({ title, active = false, last = false, children }: Props) {
  return (
    <View style={styles.stop}>
      <View style={styles.rail}>
        <View style={[styles.dot, active && styles.dotActive]} />
        {!last && <DottedLine vertical style={styles.line} />}
      </View>
      <View style={styles.content}>
        <AppText variant="label" accessibilityRole="header">
          {title}
        </AppText>
        {children}
      </View>
    </View>
  );
}

const DOT = 16;

const styles = StyleSheet.create({
  stop: { flexDirection: 'row', gap: spacing.md },
  rail: { width: DOT, alignItems: 'center', paddingTop: 1, gap: spacing.xs },
  dot: { width: DOT, height: DOT, borderWidth: 3, borderColor: colors.primary, borderRadius: radius.full },
  dotActive: { backgroundColor: colors.primary },
  line: { flex: 1, alignSelf: 'center' },
  content: { flex: 1, gap: spacing.md, paddingBottom: spacing.xl },
});
