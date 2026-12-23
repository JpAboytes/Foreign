import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

type Props = {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
};

/** Estado de error con botón de reintento (tema oscuro de la app). */
export default function ErrorState({ message, onRetry, retryLabel = 'Reintentar' }: Props) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={48} color={colors.primary} />
      <AppText style={styles.message}>{message}</AppText>
      <Button title={retryLabel} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  message: { textAlign: 'center' },
});
