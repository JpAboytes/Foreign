import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import { MATCH_LEVEL_LABELS, type MatchLevel } from '../../utils/housing';
import AppText from '../ui/AppText';

const BARS: Record<MatchLevel, number> = { high: 3, medium: 2, low: 1 };

/** Nivel de compatibilidad: lo dice el texto, las barras solo acompañan. */
export default function MatchLevelBadge({ level }: { level: MatchLevel }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={MATCH_LEVEL_LABELS[level]}>
      <View style={styles.bars}>
        {[1, 2, 3].map((bar) => (
          <View
            key={bar}
            style={[styles.bar, { height: 6 + bar * 4 }, bar <= BARS[level] && styles.filled]}
          />
        ))}
      </View>
      <AppText variant="label" style={styles.text}>
        {MATCH_LEVEL_LABELS[level]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 6, borderRadius: radius.full, backgroundColor: colors.outline },
  filled: { backgroundColor: colors.primary },
  text: { flexShrink: 1 },
});
