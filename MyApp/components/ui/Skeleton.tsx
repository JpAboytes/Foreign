import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '../../theme';

type Props = {
  height: number;
  width?: ViewStyle['width'];
  rounded?: keyof typeof radius;
  style?: StyleProp<ViewStyle>;
};

/** Silueta de algo que está cargando. Con «reducir movimiento» se queda quieta. */
export default function Skeleton({ height, width = '100%', rounded = 'photo', style }: Props) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[styles.block, { height, width, borderRadius: radius[rounded] }, animated, style]} />;
}

type GroupProps = { label?: string; children: React.ReactNode; testID?: string; style?: StyleProp<ViewStyle> };

/** Agrupa siluetas para que el lector de pantalla diga «Cargando» una sola vez. */
export function SkeletonGroup({ label = 'Cargando', children, testID, style }: GroupProps) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} testID={testID} style={style}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.surfaceRaised },
});
