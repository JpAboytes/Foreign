import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import SearchSelect from '../common/SearchSelect';
import { useCampuses } from '../../hooks/useCampuses';
import { campusLabel } from '../../services/campusService';

export interface CampusValue {
  /** null cuando la universidad se escribió a mano. */
  campusId: string | null;
  university: string;
}

interface Props {
  value: CampusValue;
  onChange: (value: CampusValue) => void;
  testID?: string;
}

const UNIVERSITY_MAX_LENGTH = 100;

/** Selector de campus con buscador; si la universidad no está, se puede escribir. */
export default function CampusPicker({ value, onChange, testID = 'campus-picker' }: Props) {
  const { campuses, loading, error, reload } = useCampuses();
  const [custom, setCustom] = useState<string | null>(null);

  const selected = campuses.find((campus) => campus.id === value.campusId);

  return (
    <SearchSelect
      testID={testID}
      label="Tu campus"
      placeholder="Elige tu campus"
      title="Elige tu campus"
      searchPlaceholder="Buscar universidad o ciudad"
      icon="school-outline"
      options={campuses.map((campus) => ({
        key: campus.id,
        title: campusLabel(campus),
        subtitle: campus.university,
        keywords: `${campus.city} ${campus.state}`,
      }))}
      selectedKey={value.campusId ?? undefined}
      valueText={selected ? campusLabel(selected) : value.university}
      onSelect={(campusId) => {
        const campus = campuses.find((item) => item.id === campusId);
        if (campus) onChange({ campusId, university: campus.shortName });
        setCustom(null);
      }}
      loading={loading}
      error={error}
      onRetry={reload}
      renderFooter={(search, close) => (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>¿No está tu universidad?</Text>
          <Text style={styles.cardText}>Escríbela y sigue. Te sugeriremos gente por estado e intereses.</Text>
          {custom === null ? (
            <TouchableOpacity
              testID={`${testID}-custom`}
              accessibilityRole="button"
              style={styles.outlineButton}
              onPress={() => setCustom(search || (value.campusId ? '' : value.university))}
            >
              <Text style={styles.outlineText}>Escribir mi universidad</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TextInput
                testID={`${testID}-custom-input`}
                accessibilityLabel="Nombre de tu universidad"
                style={styles.input}
                value={custom}
                onChangeText={setCustom}
                placeholder="Nombre de tu universidad"
                placeholderTextColor="#aaa"
                maxLength={UNIVERSITY_MAX_LENGTH}
                autoFocus
              />
              <TouchableOpacity
                testID={`${testID}-custom-save`}
                accessibilityRole="button"
                accessibilityState={{ disabled: !custom.trim() }}
                disabled={!custom.trim()}
                style={[styles.saveButton, !custom.trim() && styles.disabled]}
                onPress={() => {
                  onChange({ campusId: null, university: custom.trim() });
                  setCustom(null);
                  close();
                }}
              >
                <Text style={styles.saveText}>Usar esta universidad</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1e1e1e', borderRadius: 12, padding: 16, marginTop: 16 },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  cardText: { color: '#bbb', fontSize: 14, lineHeight: 19, marginVertical: 10 },
  outlineButton: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#555',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { color: '#ddd', fontSize: 16, fontWeight: '700' },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#444',
    borderRadius: 10,
    backgroundColor: '#121212',
    color: '#fff',
    fontSize: 16,
    marginBottom: 10,
  },
  saveButton: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#bb86fc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#121212', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
