import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, radius } from '../../theme';
import AppText from '../ui/AppText';

/** Tamaño de las iniciales respecto al círculo. */
const INITIALS_RATIO = 0.36;

const initials = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');

const colorFor = (name: string): string =>
  colors.avatars[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.avatars.length];

interface Props {
  name: string;
  photo?: string;
  size?: number;
}

/** Foto de la persona o sus iniciales si no tiene. Decorativo: el nombre va siempre al lado. */
export default function Avatar({ name, photo, size = 64 }: Props) {
  const shape = { width: size, height: size, borderRadius: radius.full };

  return photo ? (
    <Image cachePolicy="memory-disk" transition={200} source={{ uri: photo }} style={shape} accessible={false} />
  ) : (
    <View style={[styles.initials, shape, { backgroundColor: colorFor(name) }]}>
      <AppText
        variant="label"
        allowFontScaling={false}
        importantForAccessibility="no"
        style={{ fontSize: size * INITIALS_RATIO, lineHeight: size * 0.5 }}
      >
        {initials(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  initials: { alignItems: 'center', justifyContent: 'center' },
});
