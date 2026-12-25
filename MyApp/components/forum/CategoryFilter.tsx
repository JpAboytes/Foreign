import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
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

  useEffect(() => {
    const x = positions.current[String(selected)];
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - spacing.lg), animated: true });
  }, [selected]);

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
