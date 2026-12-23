import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

const COLORS = ['#7a4a2e', '#2e5f7a', '#3f6b45', '#7a2e5f', '#5a4a8a'];

const initials = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');

const colorFor = (name: string): string =>
  COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];

interface Props {
  name: string;
  photo?: string;
  size?: number;
}

/** Foto de la persona o sus iniciales si no tiene. Decorativo: el nombre va siempre al lado. */
export default function Avatar({ name, photo, size = 64 }: Props) {
  const shape = { width: size, height: size, borderRadius: size / 2 };

  return photo ? (
    <Image cachePolicy="memory-disk" transition={200} source={{ uri: photo }} style={shape} accessible={false} />
  ) : (
    <View style={[styles.initials, shape, { backgroundColor: colorFor(name) }]}>
      <Text style={[styles.text, { fontSize: size * 0.36 }]} importantForAccessibility="no">
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  initials: { alignItems: 'center', justifyContent: 'center' },
  text: { color: '#fff', fontWeight: '700' },
});
