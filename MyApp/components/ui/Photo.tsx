import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { colors, gradients, radius } from '../../theme';

type Props = {
  source: ImageSource | string | number;
  /** Qué se ve en la foto. Sin él, la foto es decorativa. */
  alt?: string;
  /** Oscurece la foto para leer texto encima; el texto va en la mitad de abajo y en blanco. */
  shade?: boolean;
  rounded?: keyof typeof radius | 'none';
  style?: StyleProp<ViewStyle>;
  /** Va encima de la foto y del degradado. */
  children?: React.ReactNode;
};

/** Foto redondeada, con degradado opcional para que el texto encima tenga contraste. */
export default function Photo({ source, alt, shade = false, rounded = 'photo', style, children }: Props) {
  return (
    <View style={[styles.frame, { borderRadius: rounded === 'none' ? 0 : radius[rounded] }, style]}>
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={200}
        accessible={!!alt}
        accessibilityLabel={alt}
      />
      {shade && <View style={[StyleSheet.absoluteFill, styles.shade]} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  shade: { backgroundImage: gradients.photoShade },
});
