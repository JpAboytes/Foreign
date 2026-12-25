import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';

const TONES = {
  neutral: { backgroundColor: colors.surfaceRaised, color: colors.text },
  /** Sobre una foto. */
  glass: { backgroundColor: colors.glass, color: colors.text },
  good: { backgroundColor: colors.surfaceRaised, color: colors.primary },
  warning: { backgroundColor: colors.wine, color: colors.text },
  bad: { backgroundColor: colors.pink, color: colors.onLight },
} as const;

type Props = { label: string; tone?: keyof typeof TONES };

/** Dato corto en píldora. No se toca: para elegir está `FilterPill`. */
export default function InfoTag({ label, tone = 'neutral' }: Props) {
  const { backgroundColor, color } = TONES[tone];
  return (
    <View style={[styles.tag, { backgroundColor }]}>
      <AppText variant="caption" color={color}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
});
