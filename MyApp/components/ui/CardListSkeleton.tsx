import React from 'react';
import { StyleSheet } from 'react-native';
import { spacing } from '../../theme';
import Skeleton, { SkeletonGroup } from './Skeleton';

type Props = {
  /** Qué se está cargando, p. ej. «Cargando mentores». */
  label: string;
  /** Alto aproximado de cada tarjeta. */
  height: number;
  count?: number;
  rounded?: React.ComponentProps<typeof Skeleton>['rounded'];
  testID?: string;
};

/** Siluetas de una lista de tarjetas mientras carga. */
export default function CardListSkeleton({ label, height, count = 4, rounded = 'card', testID }: Props) {
  return (
    <SkeletonGroup label={label} testID={testID} style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} rounded={rounded} />
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md, padding: spacing.lg },
});
