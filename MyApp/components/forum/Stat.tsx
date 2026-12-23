import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  text: string;
  accessibilityLabel?: string;
};

/** Icono con su número: respuestas, me gusta, comentarios. */
export default function Stat({ icon, text, accessibilityLabel }: Props) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />
      <AppText variant="detail" color={colors.textMuted} accessibilityLabel={accessibilityLabel}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
