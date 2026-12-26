import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

type Props = {
  title?: string;
  message: string;
  actionLabel: string;
  onPress: () => void;
  /** Sobre vino, para completar el perfil; si no, tarjeta con mochila. */
  highlighted?: boolean;
  testID?: string;
};

/** Tarjeta que invita a hacer algo: mandar la primera postal o completar el perfil. */
export default function InviteCard({ title, message, actionLabel, onPress, highlighted = false, testID }: Props) {
  return (
    <View testID={testID} style={[styles.card, highlighted ? styles.highlighted : styles.plain]}>
      {!highlighted && <MaterialCommunityIcons name="bag-personal-outline" size={40} color={colors.primary} />}
      {!!title && (
        <AppText variant="headline" style={styles.centered}>
          {title}
        </AppText>
      )}
      <AppText
        variant={highlighted ? 'body' : 'detail'}
        color={highlighted ? colors.text : colors.textMuted}
        style={!highlighted && styles.centered}
      >
        {message}
      </AppText>
      <Button title={actionLabel} onPress={onPress} variant={highlighted ? 'secondary' : 'primary'} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.xl, borderRadius: radius.card },
  plain: { alignItems: 'center', borderWidth: 2, borderStyle: 'dotted', borderColor: colors.primary },
  highlighted: { alignItems: 'flex-start', backgroundColor: colors.wine },
  centered: { textAlign: 'center' },
});
