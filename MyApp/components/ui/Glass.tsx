import React, { type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors, radius } from '../../theme';

type Props = {
  /** El `BlurTargetView` que queda detrás. Sin él se ve solo el tono translúcido. */
  target: React.RefObject<ComponentRef<typeof View> | null> | null;
  rounded?: keyof typeof radius;
};

/**
 * Fondo de vidrio: se pone como primer hijo de lo que flota sobre fotos.
 * Antes de Android 12 el desenfoque es lento y queda solo el tono, que ya da contraste al texto blanco.
 */
export default function Glass({ target, rounded = 'full' }: Props) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius[rounded] }]}>
      {target && (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={50}
          tint="default"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, styles.tone]} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  tone: { backgroundColor: colors.glass },
});
