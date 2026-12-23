import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';

/** Etiqueta de solo lectura, p. ej. un interés. */
export default function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <AppText variant="label">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.wine,
  },
});
