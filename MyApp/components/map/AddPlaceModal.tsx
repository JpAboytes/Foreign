import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlaceDraft } from '../../hooks/useAddPlace';
import type { PlaceVisibility } from '../../services/mapService';
import { colors, radius, spacing } from '../../theme';
import { PLACE_CATEGORIES } from '../../utils/places';
import FullScreenModal from '../common/FullScreenModal';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Field from '../ui/Field';
import FilterPill from '../ui/FilterPill';
import Photo from '../ui/Photo';
import StarRating from './StarRating';

const VISIBILITY: {
  id: PlaceVisibility;
  label: string;
  hint: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}[] = [
  { id: 'community', label: 'Comunidad', hint: 'Cualquiera en Foreign', icon: 'earth' },
  { id: 'friends', label: 'Solo amigos', hint: 'Solo tus amistades', icon: 'people' },
];

interface Props {
  visible: boolean;
  draft: PlaceDraft;
  onChange: (changes: Partial<PlaceDraft>) => void;
  onPickImages: () => void;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  error: string;
}

const Section = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={styles.section}>
    <AppText variant="label">{label}</AppText>
    {children}
  </View>
);

export default function AddPlaceModal({
  visible,
  draft,
  onChange,
  onPickImages,
  onCancel,
  onSave,
  saving,
  error,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <FullScreenModal testID="add-place" visible={visible} title="Agregar lugar" onClose={onCancel}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      >
        <Section label="Fotos (opcional)">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos} style={styles.bleed}>
            <Pressable
              testID="add-place-photos"
              accessibilityRole="button"
              accessibilityLabel="Elegir fotos"
              style={({ pressed }) => [styles.photo, styles.addPhoto, pressed && styles.pressed]}
              onPress={onPickImages}
            >
              <Ionicons name="camera-outline" size={28} color={colors.primary} />
              <AppText variant="label">Fotos</AppText>
            </Pressable>
            {draft.images.map((uri, index) => (
              <Photo key={uri} source={{ uri }} alt={`Foto ${index + 1}`} style={styles.photo} />
            ))}
          </ScrollView>
        </Section>

        <Field
          testID="add-place-name"
          label="Nombre del lugar"
          value={draft.name}
          onChangeText={(name) => onChange({ name })}
          placeholder="Ej. Tacos El Güero"
          maxLength={100}
        />
        <Field
          testID="add-place-description"
          label="¿Por qué lo recomiendas?"
          value={draft.description}
          onChangeText={(description) => onChange({ description })}
          placeholder="Precio, horario, qué pedir…"
          multiline
        />

        <Section label="Categoría">
          <View style={styles.pills}>
            {PLACE_CATEGORIES.map(({ id, label }) => (
              <FilterPill
                key={id}
                testID={`add-place-category-${id}`}
                label={label}
                selected={draft.category === id}
                onPress={() => onChange({ category: id })}
              />
            ))}
          </View>
        </Section>

        <Section label="¿Quién lo ve?">
          <View style={styles.options}>
            {VISIBILITY.map(({ id, label, hint, icon }) => {
              const selected = draft.visibility === id;
              return (
                <Pressable
                  key={id}
                  testID={`add-place-visibility-${id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${label}. ${hint}`}
                  style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}
                  onPress={() => onChange({ visibility: id })}
                >
                  <Ionicons name={icon} size={24} color={selected ? colors.primary : colors.textMuted} />
                  <AppText variant="label">{label}</AppText>
                  <AppText variant="caption" color={colors.textMuted}>{hint}</AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.warning}>
            <Ionicons name="warning-outline" size={20} color={colors.star} />
            <AppText variant="detail" style={styles.warningText}>No publiques tu casa ni la de alguien más.</AppText>
          </View>
        </Section>

        <Section label="Tu calificación">
          <StarRating value={draft.stars} onChange={(stars) => onChange({ stars })} />
        </Section>

        {!!error && (
          <AppText variant="detail" color={colors.pink} accessibilityRole="alert" testID="add-place-error">{error}</AppText>
        )}
        <Button testID="add-place-save" title="Guardar lugar" size="large" loading={saving} onPress={onSave} />
      </ScrollView>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, padding: spacing.lg },
  section: { gap: spacing.sm },
  /** Las fotos se deslizan hasta el borde de la pantalla. */
  bleed: { marginHorizontal: -spacing.lg },
  photos: { gap: spacing.md, paddingHorizontal: spacing.lg },
  photo: { width: 120, height: 120 },
  addPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 2,
    borderStyle: 'dotted',
    borderColor: colors.primary,
    borderRadius: radius.photo,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  options: { flexDirection: 'row', gap: spacing.md },
  option: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.lg,
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary },
  warning: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  warningText: { flex: 1 },
  pressed: { opacity: 0.75 },
});
