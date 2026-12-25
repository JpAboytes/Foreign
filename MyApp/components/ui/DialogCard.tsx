import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

type Props = {
  children: React.ReactNode;
  /** Tocar fuera de la tarjeta. */
  onPressOutside?: () => void;
  /** Gesto de regresar de VoiceOver. */
  onEscape?: () => void;
  testID?: string;
};

/** Tarjeta al centro de la pantalla, sobre un fondo oscuro. */
export default function DialogCard({ children, onPressOutside, onEscape, testID }: Props) {
  return (
    <View style={styles.scrim}>
      {/* El lector de pantalla no lo ve: cierra con los botones o con su gesto de regresar. */}
      {onPressOutside && <Pressable accessible={false} onPress={onPressOutside} style={StyleSheet.absoluteFill} />}
      <View style={styles.card} accessibilityViewIsModal onAccessibilityEscape={onEscape} testID={testID}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.scrim },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    alignSelf: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
});
