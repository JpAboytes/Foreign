import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../theme';
import Avatar from '../common/Avatar';
import AppText from './AppText';

type Props = {
  name: string;
  photo?: string;
  /** Segunda línea: universidad, hora, último mensaje. */
  detail?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/** Foto, nombre y una línea de detalle. */
export default function Person({ name, photo, detail, size = 44, style }: Props) {
  return (
    <View style={[styles.person, style]}>
      <Avatar name={name} photo={photo} size={size} />
      <View style={styles.texts}>
        <AppText variant={size > 48 ? 'headline' : 'label'} numberOfLines={1}>
          {name}
        </AppText>
        {!!detail && (
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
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
