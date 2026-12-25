import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import TextLink from '../ui/TextLink';

type Props = { text: string; onRetry: () => void; testID?: string };

/** Algo no cargó, pero el resto de la pantalla sigue sirviendo. */
export default function LoadFailure({ text, onRetry, testID }: Props) {
  return (
    <View style={styles.row} testID={testID}>
      <AppText variant="detail" color={colors.textMuted} style={styles.text} accessibilityLiveRegion="polite">
        {text}
      </AppText>
      <TextLink title="Reintentar" accessibilityLabel={`${text} Reintentar`} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  text: { flexShrink: 1 },
});
