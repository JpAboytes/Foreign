import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../../theme';
import AppText from './AppText';

type Props = {
  /** Texto corto: una uni, un lugar. */
  title: string;
  detail?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
  size?: number;
};

/** Sello redondo de viaje. */
export default function Stamp({ title, detail, icon = 'school-outline', color = colors.text, size = 84 }: Props) {
  return (
    <View
      accessible
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={[styles.outer, { width: size, height: size, borderColor: color }]}
    >
      <View style={[styles.inner, { borderColor: color }]}>
        <Ionicons name={icon} size={16} color={color} />
        <AppText variant="caption" color={color} numberOfLines={detail ? 1 : 2} maxFontSizeMultiplier={1.1} style={styles.text}>
          {title}
        </AppText>
        {detail && (
          <AppText variant="caption" color={color} numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.text}>
            {detail}
          </AppText>
        )}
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
