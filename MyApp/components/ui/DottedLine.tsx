import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../../theme';

type Props = {
  color?: string;
  style?: StyleProp<ViewStyle>;
};

const DOT = 2;
const STEP = 6;

/**
 * Línea punteada de rutas y boletos. Usa un degradado repetido porque Android
 * no dibuja `borderStyle: 'dotted'` en un solo lado. Es decorativa.
 */
export default function DottedLine({ color = colors.primary, style }: Props) {
  return (
    <View
      accessible={false}
      style={[
        {
          height: DOT,
          flex: 1,
          backgroundImage: `linear-gradient(to right, ${color} ${DOT}px, transparent ${DOT}px)`,
          backgroundSize: `${STEP}px ${DOT}px`,
          backgroundRepeat: 'repeat-x',
        },
        style,
      ]}
    />
  );
}
