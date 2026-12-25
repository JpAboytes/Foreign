import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import { placeCode } from '../../utils/placeCodes';
import AppText from './AppText';
import DottedLine from './DottedLine';

type Props = {
  /** Estado o ciudad, con su nombre completo. */
  from: string;
  to: string;
  /** Lo que va debajo del origen si no es su nombre, p. ej. «Hermosillo, Sonora». */
  fromLabel?: string;
  /** Lo que va debajo del destino si no es su nombre, p. ej. «CETYS Mexicali». */
  toLabel?: string;
  size?: 'medium' | 'large';
  color?: string;
};

/** SON ···mochila··· MXL. Un lugar sin código conocido se escribe con su nombre completo. */
export default function RouteLine({ from, to, fromLabel, toLabel, size = 'medium', color = colors.primary }: Props) {
  const fromCode = placeCode(from);
  const toCode = placeCode(to);
  const origin = fromLabel ?? from;
  const destination = toLabel ?? to;
  const shownFrom = fromCode ?? from;
  const shownTo = toCode ?? to;
  // Debajo va el nombre solo si dice algo más que lo de arriba.
  const underFrom = origin === shownFrom ? '' : origin;
  const underTo = destination === shownTo ? '' : destination;
  const variantFor = (code: string | null) => (code ? (size === 'large' ? 'display' : 'title') : 'headline');

  // Un código no se parte: si no cabe se achica. Un nombre completo sí pasa a otro renglón.
  const fit = (code: string | null) => (code ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : {});

  return (
    <View accessible accessibilityLabel={`De ${origin} a ${destination}`}>
      <View style={styles.row}>
        <AppText variant={variantFor(fromCode)} {...fit(fromCode)} style={[styles.place, !!fromCode && !toCode && styles.fixed]}>
          {shownFrom}
        </AppText>
        <View style={styles.line}>
          <DottedLine color={color} />
          <MaterialCommunityIcons name="bag-personal-outline" size={22} color={color} />
          <DottedLine color={color} />
        </View>
        <AppText variant={variantFor(toCode)} {...fit(toCode)} style={[styles.place, styles.end, !!toCode && !fromCode && styles.fixed]}>
          {shownTo}
        </AppText>
      </View>
      {!!(underFrom || underTo) && (
        <View style={styles.names}>
          <AppText variant="caption" style={styles.name}>
            {underFrom}
          </AppText>
          <AppText variant="caption" style={[styles.name, styles.end]}>
            {underTo}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  place: { flexShrink: 1 },
  // Junto a un nombre completo, el código conserva su ancho y el nombre pasa a otro renglón.
  fixed: { flexShrink: 0 },
  line: { flex: 1, minWidth: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  names: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  name: { flex: 1 },
  end: { textAlign: 'right' },
});
