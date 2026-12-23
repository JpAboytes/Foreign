import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

type Props = {
  message: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Qué puede hacer la persona para que deje de estar vacío. */
  action?: { label: string; onPress: () => void };
  testID?: string;
};

/** Estado vacío para listas (tema oscuro de la app). */
export default function EmptyState({ message, icon = 'file-tray-outline', action, testID }: Props) {
  return (
    <View style={styles.container} testID={testID}>
      <Ionicons name={icon} size={48} color={colors.primary} />
      <AppText style={styles.message}>{message}</AppText>
      {action && <Button title={action.label} onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center', alignItems: 'center', gap: spacing.lg, padding: spacing.xl },
  message: { textAlign: 'center' },
});
