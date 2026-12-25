import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RoomieSort } from '../../hooks/useRoomies';
import { campusLabel, type Campus } from '../../services/campusService';
import { colors, spacing } from '../../theme';
import { LISTING_KIND_LABELS, LISTING_KINDS, type ListingKind } from '../../utils/housing';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import ChoiceGroup from '../ui/ChoiceGroup';
import DateField from '../ui/DateField';
import Field from '../ui/Field';
import SelectField from '../ui/SelectField';
import ScreenHeader from '../navigation/ScreenHeader';

export interface RoomieFilters {
  campusId: string | null;
  kind: ListingKind | null;
  maxPriceMxn: number | null;
  availableBy: string | null;
  sort: RoomieSort;
}

export const NO_FILTERS: Omit<RoomieFilters, 'campusId'> = {
  kind: null,
  maxPriceMxn: null,
  availableBy: null,
  sort: 'recent',
};

const ANY_KIND = 'any';
const KINDS = [
  { value: ANY_KIND, label: 'Todo' },
  ...LISTING_KINDS.map((kind) => ({ value: kind as string, label: LISTING_KIND_LABELS[kind] })),
];
const SORTS = [
  { value: 'recent', label: 'Recientes' },
  { value: 'match', label: 'Compatibilidad' },
] as const;

type Props = {
  value: RoomieFilters;
  campuses: Campus[];
  /** null: no se sabe todavía. */
  hasHabits: boolean | null;
  onApply: (filters: RoomieFilters) => void;
  onOpenHabits: () => void;
  onClose: () => void;
};

/** Filtros de la lista. Se monta al abrirla, así que siempre empieza con lo que está aplicado. */
export default function FiltersModal({ value, campuses, hasHabits, onApply, onOpenHabits, onClose }: Props) {
  const { bottom } = useSafeAreaInsets();
  const [draft, setDraft] = useState(value);
  const change = (patch: Partial<RoomieFilters>) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView
        testID="roomie-filters"
        style={styles.screen}
        behavior={Platform.OS === 'android' ? 'height' : undefined}
      >
        <ScreenHeader title="Filtros" onBack={onClose} />
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
        >
          {campuses.length > 0 && (
            <SelectField
              label="Campus"
              icon="school-outline"
              value={draft.campusId ?? ''}
              options={campuses.map((campus) => ({ value: campus.id, label: campusLabel(campus) }))}
              onChange={(campusId) => change({ campusId })}
              testID="filters-campus"
            />
          )}
          <ChoiceGroup
            label="Tipo"
            options={KINDS}
            isSelected={(kind) => kind === (draft.kind ?? ANY_KIND)}
            onPress={(kind) => change({ kind: kind === ANY_KIND ? null : (kind as ListingKind) })}
            testID="filters-kind"
          />
          <Field
            label="Precio máximo al mes"
            placeholder="Sin límite"
            keyboardType="number-pad"
            maxLength={6}
            value={draft.maxPriceMxn ? String(draft.maxPriceMxn) : ''}
            onChangeText={(text) => change({ maxPriceMxn: Number(text.replace(/\D/g, '')) || null })}
            testID="filters-price"
          />
          <DateField
            label="Disponible a más tardar"
            emptyLabel="Cualquier fecha"
            value={draft.availableBy}
            onChange={(availableBy) => change({ availableBy })}
            testID="filters-date"
          />
          <ChoiceGroup
            label="Ordenar por"
            options={SORTS}
            isSelected={(sort) => sort === draft.sort}
            onPress={(sort) => (sort === 'match' && hasHabits === false ? onOpenHabits() : change({ sort }))}
            testID="filters-sort"
          />
          {hasHabits === false && (
            <AppText variant="caption" color={colors.textMuted}>
              Para ordenar por compatibilidad, primero contesta Mis hábitos.
            </AppText>
          )}
          <Button title="Ver resultados" size="large" onPress={() => onApply(draft)} testID="filters-apply" />
          <Button
            title="Quitar filtros"
            size="large"
            variant="secondary"
            onPress={() => onApply({ ...NO_FILTERS, campusId: draft.campusId })}
            testID="filters-clear"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
});
