import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, shadows, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

interface Props {
  title?: string;
  message: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

/** Aviso sobre el mapa. */
export default function MapNotice({ title, message, action, testID }: Props) {
  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.text}>
        {!!title && <AppText variant="headline">{title}</AppText>}
        <AppText variant="detail">{message}</AppText>
      </View>
      {action && <Button title={action.label} variant="secondary" onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
    boxShadow: shadows.floating,
  },
  text: { flex: 1, gap: spacing.xs },
});
