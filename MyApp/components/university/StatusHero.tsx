import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone?: 'default' | 'bad';
  title: string;
  text: string;
  children?: React.ReactNode;
};

/** Estado al centro: icono, título, explicación y, si hace falta, una acción. */
export default function StatusHero({ icon, tone = 'default', title, text, children }: Props) {
  return (
    <View style={styles.hero}>
      <Ionicons name={icon} size={48} color={tone === 'bad' ? colors.pink : colors.primary} />
      <AppText variant="title" accessibilityRole="header" style={styles.center}>
        {title}
      </AppText>
      <AppText style={styles.center}>{text}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  center: { textAlign: 'center' },
});
