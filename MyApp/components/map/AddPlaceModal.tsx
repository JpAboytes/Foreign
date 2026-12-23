import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Chip from '../common/Chip';
import FullScreenModal from '../common/FullScreenModal';
import StarRating from './StarRating';
import type { PlaceDraft } from '../../hooks/useAddPlace';
import type { PlaceVisibility } from '../../services/mapService';
import { PLACE_CATEGORIES } from '../../utils/places';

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
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
      >
        <Text style={styles.label}>Nombre</Text>
        <TextInput
          testID="add-place-name"
          accessibilityLabel="Nombre del lugar"
          style={styles.input}
          value={draft.name}
          onChangeText={(name) => onChange({ name })}
          placeholder="Ej. Tacos El Güero"
          placeholderTextColor="#aaa"
          maxLength={100}
        />

        <Text style={styles.label}>¿Por qué lo recomiendas?</Text>
        <TextInput
          testID="add-place-description"
          accessibilityLabel="¿Por qué lo recomiendas?"
          style={[styles.input, styles.multiline]}
          value={draft.description}
          onChangeText={(description) => onChange({ description })}
          placeholder="Precio, horario, qué pedir…"
          placeholderTextColor="#aaa"
          multiline
        />

        <Text style={styles.label}>Categoría</Text>
        <View style={styles.chips}>
          {PLACE_CATEGORIES.map(({ id, label }) => (
            <Chip
              key={id}
              testID={`add-place-category-${id}`}
              label={label}
              selected={draft.category === id}
              onPress={() => onChange({ category: id })}
            />
          ))}
        </View>

        <Text style={styles.label}>¿Quién lo ve?</Text>
        <View style={styles.options}>
          {VISIBILITY.map(({ id, label, hint, icon }) => {
            const selected = draft.visibility === id;
            return (
              <TouchableOpacity
                key={id}
                testID={`add-place-visibility-${id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${label}. ${hint}`}
                style={[styles.option, selected && styles.optionSelected]}
                onPress={() => onChange({ visibility: id })}
              >
                <Ionicons name={icon} size={22} color={selected ? '#bb86fc' : '#aaa'} />
                <Text style={styles.optionLabel}>{label}</Text>
                <Text style={styles.optionHint}>{hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.warning}>
          <Ionicons name="warning-outline" size={20} color="#FFCA28" />
          <Text style={styles.warningText}>No publiques tu casa ni la de alguien más.</Text>
        </View>

        <Text style={styles.label}>Fotos (opcional)</Text>
        <View style={styles.photos}>
          <TouchableOpacity
            testID="add-place-photos"
            accessibilityRole="button"
            accessibilityLabel="Elegir fotos"
            style={[styles.photo, styles.addPhoto]}
            onPress={onPickImages}
          >
            <Ionicons name="camera-outline" size={24} color="#ddd" />
            <Text style={styles.addPhotoText}>Fotos</Text>
          </TouchableOpacity>
          {draft.images.map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.photo} contentFit="cover" />
          ))}
        </View>

        <Text style={styles.label}>Tu calificación</Text>
        <StarRating value={draft.stars} onChange={(stars) => onChange({ stars })} />

        {!!error && (
          <Text style={styles.error} accessibilityRole="alert" testID="add-place-error">{error}</Text>
        )}
        <TouchableOpacity
          testID="add-place-save"
          accessibilityRole="button"
          accessibilityState={{ disabled: saving, busy: saving }}
          style={[styles.save, saving && styles.disabled]}
          onPress={onSave}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#121212" /> : <Text style={styles.saveText}>Guardar lugar</Text>}
        </TouchableOpacity>
      </ScrollView>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20 },
  label: { color: '#ccc', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#1e1e1e',
    color: '#fff',
    fontSize: 16,
    marginBottom: 16,
  },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  options: { flexDirection: 'row', gap: 10 },
  option: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#1e1e1e',
  },
  optionSelected: { borderColor: '#bb86fc', backgroundColor: '#2a2140' },
  optionLabel: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 8 },
  optionHint: { color: '#bbb', fontSize: 13, marginTop: 2 },
  warning: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 16 },
  warningText: { flex: 1, color: '#ddd', fontSize: 14, marginLeft: 8 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  photo: { width: 76, height: 76, borderRadius: 10 },
  addPhoto: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#666',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoText: { color: '#ddd', fontSize: 13, marginTop: 2 },
  error: { color: '#ff8a80', fontSize: 14, marginTop: 8 },
  save: {
    minHeight: 48,
    marginTop: 16,
    borderRadius: 10,
    backgroundColor: '#bb86fc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#121212', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
