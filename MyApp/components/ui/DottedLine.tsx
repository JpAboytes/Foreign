import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../../theme';

type Props = {
  color?: string;
  vertical?: boolean;
  style?: StyleProp<ViewStyle>;
};

const DOT = 2;
const STEP = 6;

/**
 * Línea punteada de rutas y boletos. Usa un degradado repetido porque Android
 * no dibuja `borderStyle: 'dotted'` en un solo lado. Es decorativa.
 */
export default function DottedLine({ color = colors.primary, vertical = false, style }: Props) {
  return (
    <View
      accessible={false}
      style={[
        vertical ? { width: DOT, alignSelf: 'stretch' } : { height: DOT, flex: 1 },
        {
          backgroundImage: `linear-gradient(${vertical ? 'to bottom' : 'to right'}, ${color} ${DOT}px, transparent ${DOT}px)`,
          backgroundSize: vertical ? `${DOT}px ${STEP}px` : `${STEP}px ${DOT}px`,
          backgroundRepeat: vertical ? 'repeat-y' : 'repeat-x',
        },
        style,
      ]}
    />
  );
}
