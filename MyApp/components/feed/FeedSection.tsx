import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  title: string;
  children: React.ReactNode;
};

/** Bloque del inicio: título y contenido a todo el ancho. Va con fondo porque sube encima de la portada. */
export default function FeedSection({ title, children }: Props) {
  return (
    <View style={styles.section}>
      <AppText variant="headline" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    backgroundColor: colors.background,
  },
});
