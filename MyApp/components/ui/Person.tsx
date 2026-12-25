import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from './AppText';

type Props = {
  name: string;
  photo?: string;
  /** En lugar de la foto o las iniciales, p. ej. la ilustración de un plan. */
  picture?: React.ReactNode;
  /** Segunda línea: universidad, hora, último mensaje. */
  detail?: string;
  /** Renglones del detalle antes de cortarlo. */
  detailLines?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/** Foto, nombre y una línea de detalle. */
export default function Person({ name, photo, picture, detail, detailLines = 2, size = 44, style }: Props) {
  return (
    <View style={[styles.person, style]}>
      {picture ?? <Avatar name={name} photo={photo} size={size} />}
      <View style={styles.texts}>
        <AppText variant={size > 48 ? 'headline' : 'label'} numberOfLines={2}>
          {name}
        </AppText>
        {!!detail && (
          <AppText variant="caption" color={colors.textMuted} numberOfLines={detailLines}>
            {detail}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexShrink: 1 },
  texts: { flexShrink: 1, gap: 2 },
});
