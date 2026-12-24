import React from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { motion } from '../../theme';

type Props = {
  /** Deslizar a la izquierda. Sin él, la tarjeta regresa a su lugar. */
  onNext?: () => void;
  /** Deslizar a la derecha. */
  onPrevious?: () => void;
  children: React.ReactNode;
};

/** Distancia o velocidad con la que el gesto cuenta como pasar de tarjeta. */
const DISTANCE = 80;
const VELOCITY = 600;

/**
 * Tarjeta que se pasa deslizando de lado. Quien la usa le pone `key` por tarjeta para que la
 * siguiente empiece centrada. Con «reducir movimiento» cambia sin desplazarse.
 */
export default function SwipeArea({ onNext, onPrevious, children }: Props) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);

  const pan = usePanGesture({
    enabled: !!onNext || !!onPrevious,
    // Solo de lado: hacia arriba y abajo se desliza la lista.
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      'worklet';
      if (!reduceMotion) x.value = event.translationX;
    },
    onDeactivate: (event) => {
      'worklet';
      const { translationX, velocityX } = event;
      // La velocidad cuenta solo hacia el mismo lado: regresar rápido es arrepentirse.
      const fast = Math.sign(velocityX) === Math.sign(translationX) && Math.abs(velocityX) > VELOCITY;
      const passed = !event.canceled && (Math.abs(translationX) > DISTANCE || fast);
      const change = translationX < 0 ? onNext : onPrevious;
      if (!passed || !change) {
        x.value = withTiming(0, { duration: motion.base });
      } else if (reduceMotion) {
        scheduleOnRN(change);
      } else {
        x.value = withTiming(Math.sign(translationX) * width, { duration: motion.base }, (finished) => {
          if (finished) scheduleOnRN(change);
        });
      }
    },
  });

  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={animated}>{children}</Animated.View>
    </GestureDetector>
  );
}
