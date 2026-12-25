import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  text: string;
  color?: string;
};

/** Icono con título y explicación. */
export default function InfoRow({ icon, title, text, color = colors.primary }: Props) {
  return (
    <View style={styles.row} accessible>
      <Ionicons name={icon} size={24} color={color} />
      <View style={styles.texts}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="detail" color={colors.textMuted}>
          {text}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  texts: { flex: 1, gap: spacing.xs },
});
