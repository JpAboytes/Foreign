import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../../theme';
import AppText from './AppText';

type Props = {
  /** Texto corto: el nombre de un lugar. */
  title: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
  size?: number;
};

const MAX_SCALE = 1.3;

/** Sello redondo de viaje. */
export default function Stamp({ title, icon, color = colors.text, size = 84 }: Props) {
  // El sello crece con la letra del teléfono para que el texto no se corte.
  const { fontScale } = useWindowDimensions();
  const side = size * Math.min(Math.max(fontScale, 1), MAX_SCALE);
  return (
    <View
      accessible
      accessibilityLabel={title}
      style={[styles.outer, { width: side, height: side, borderColor: color }]}
    >
      <View style={[styles.inner, { borderColor: color }]}>
        <Ionicons name={icon} size={16} color={color} />
        <AppText variant="caption" color={color} numberOfLines={2} maxFontSizeMultiplier={MAX_SCALE} style={styles.text}>
          {title}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    padding: 3,
    borderWidth: 2,
    borderRadius: radius.full,
    backgroundColor: colors.glass,
    transform: [{ rotate: '-12deg' }],
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1,
    borderStyle: 'dotted',
    borderRadius: radius.full,
  },
  text: { textAlign: 'center' },
});
