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
  /** Lo que va debajo del destino si no es su nombre, p. ej. «CETYS Mexicali». */
  toLabel?: string;
  size?: 'medium' | 'large';
  color?: string;
};

/** SON ···mochila··· MXL. Un lugar sin código conocido se escribe con su nombre completo. */
export default function RouteLine({ from, to, toLabel, size = 'medium', color = colors.primary }: Props) {
  const fromCode = placeCode(from);
  const toCode = placeCode(to);
  const destination = toLabel ?? to;
  const variantFor = (code: string | null) => (code ? (size === 'large' ? 'display' : 'title') : 'headline');

  return (
    <View accessible accessibilityLabel={`De ${from} a ${destination}`}>
      <View style={styles.row}>
        <AppText variant={variantFor(fromCode)} style={styles.place}>
          {fromCode ?? from}
        </AppText>
        <View style={styles.line}>
          <DottedLine color={color} />
          <MaterialCommunityIcons name="bag-personal-outline" size={22} color={color} />
          <DottedLine color={color} />
        </View>
        <AppText variant={variantFor(toCode)} style={[styles.place, styles.end]}>
          {toCode ?? to}
        </AppText>
      </View>
      {(fromCode || toCode || toLabel) && (
        <View style={styles.names}>
          <AppText variant="caption" style={styles.name}>
            {fromCode ? from : ''}
          </AppText>
          <AppText variant="caption" style={[styles.name, styles.end]}>
            {toCode || toLabel ? destination : ''}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  place: { flexShrink: 1 },
  line: { flex: 1, minWidth: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  names: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  name: { flex: 1 },
  end: { textAlign: 'right' },
});
