import React, { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ForumCategory } from '../../services/forumService';
import { spacing } from '../../theme';
import FilterPill from '../ui/FilterPill';

type Props = {
  categories: ForumCategory[];
  /** `null` es «Todas». */
  selected: string | null;
  onSelect: (slug: string | null) => void;
};

/** Fila de categorías que se desliza; la elegida siempre queda a la vista. */
export default function CategoryFilter({ categories, selected, onSelect }: Props) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Record<string, number>>({});
  const options = [{ slug: null, name: 'Todas' }, ...categories];

  // La última que ya se dejó a la vista: si no cambió, se respeta a dónde deslizó la persona.
  const revealed = useRef<string | null>(null);
  const reveal = useCallback(() => {
    if (revealed.current === selected) return;
    const x = positions.current[String(selected)];
    // Fuera de «Todas», cero es que la fila sigue tapada en web; la medida buena llega por `onLayout`.
    if (x === undefined || (selected !== null && x === 0)) return;
    revealed.current = selected;
    scroll.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: true });
  }, [selected]);

  // Al publicar, la categoría cambia con el foro todavía tapado y ahí no se desliza: se hace al enfocarlo.
  useFocusEffect(
    useCallback(() => {
      const frame = requestAnimationFrame(reveal);
      return () => cancelAnimationFrame(frame);
    }, [reveal])
  );

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {options.map(({ slug, name }) => (
        <FilterPill
          key={String(slug)}
          label={name}
          selected={slug === selected}
          onPress={() => onSelect(slug)}
          onLayout={(event) => {
            positions.current[String(slug)] = event.nativeEvent.layout.x;
            if (slug === selected) reveal();
          }}
          testID={`forum-category-${slug ?? 'todas'}`}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.lg },
});
