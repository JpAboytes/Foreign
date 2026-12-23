import React from 'react';
import { Text, type TextProps } from 'react-native';
import { colors, type } from '../../theme';

type Props = TextProps & {
  variant?: keyof typeof type;
  color?: string;
};

/** Texto con la letra y los tamaños del tema. */
export default function AppText({ variant = 'body', color = colors.text, style, ...props }: Props) {
  return <Text {...props} style={[type[variant], { color }, style]} />;
}
