import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';

const TONES = {
  info: colors.textMuted,
  good: colors.primary,
  bad: colors.pink,
} as const;

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  text?: string;
  tone?: keyof typeof TONES;
  /** Falso para un consejo fijo de la pantalla, que se lee al llegar a él. */
  announce?: boolean;
  /** Acción debajo del texto. */
  children?: React.ReactNode;
  testID?: string;
};

/** Estado del raite o aviso corto, con icono y texto. */
export default function Notice({ icon, title, text, tone = 'info', announce = true, children, testID }: Props) {
  useAnnouncement(announce ? [title, text].filter(Boolean).join('. ') : null, { onMount: true });
  return (
    <View accessible={!children} accessibilityLiveRegion={announce ? 'polite' : 'none'} style={styles.notice} testID={testID}>
      <Ionicons name={icon} size={24} color={TONES[tone]} />
      <View style={styles.texts}>
        <AppText variant="label">{title}</AppText>
        {!!text && (
          <AppText variant="detail" color={colors.textMuted}>
            {text}
          </AppText>
        )}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  texts: { flex: 1, gap: spacing.xs },
});
