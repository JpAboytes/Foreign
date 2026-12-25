import React, { useState, useEffect } from 'react';
import { Text, TextInput, TouchableOpacity, StyleSheet, View, ActivityIndicator } from 'react-native';
import { Alert } from '../../../utils/alerts';
import { updateEditableItem } from '../../../services/adminService';
import { useEditableItem } from '../../../hooks/useEditableItem';
import ErrorState from '../../../components/common/ErrorState';
import { ObjectionableContentError } from '../../../utils/contentFilter';
import { PROFILE_NAME_MAX_LENGTH } from '../../../utils/profileLimits';
import { useRouter, useLocalSearchParams } from 'expo-router';

import { logError } from '../../../services/monitoring';
export default function EditItem() {
  const params = useLocalSearchParams();
  // Garantizar que los parámetros sean strings
  const itemId = typeof params.itemId === 'string' ? params.itemId : '';
  const category = typeof params.category === 'string' ? params.category : '';
  
  const router = useRouter();
  
  const [name, setName] = useState('');
  const [areasInput, setAreasInput] = useState('');

  // Solo estudiantes y mentores se editan aquí; posts, ubicaciones y foros solo se moderan (eliminar).
  const editable = category === 'users' || category === 'mentors';

  const [saving, setSaving] = useState(false);
  const { item, loading, error, reload } = useEditableItem(category, itemId);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    if (category === 'mentors') {
      setAreasInput(item.areas.join(', '));
    }
  }, [item, category]);

  const handleUpdate = async () => {
    if (saving) return;
    if (!name.trim()) return Alert.alert('El nombre es obligatorio');
    setSaving(true);
    try {
      await updateEditableItem(category as 'users' | 'mentors', itemId, {
        name: name.trim(),
        areas:
          category === 'mentors'
            ? areasInput.split(',').map(a => a.trim()).filter(a => a)
            : undefined,
      });
      router.back();
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        return Alert.alert('Contenido no permitido', error.message);
      }
      logError('Error al guardar', error);
      Alert.alert('Error', 'No se pudieron guardar los cambios');
    } finally {
      setSaving(false);
    }
  };

  if (!editable) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>Este tipo de elemento no se edita desde el panel. Puedes eliminarlo desde la lista.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center]} testID="edit-item-loading">
        <ActivityIndicator size="large" color="#b388ff" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container} testID="edit-item-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Campos comunes */}
      <Text style={styles.label}>Nombre</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={PROFILE_NAME_MAX_LENGTH} />

      {/* Solo para mentores */}
      {category === 'mentors' && (
        <>
          <Text style={styles.label}>Áreas (coma separadas)</Text>
          <TextInput
            style={styles.input}
            value={areasInput}
            onChangeText={setAreasInput}
            placeholder="Ej. Deportes, Tecnología"
            placeholderTextColor="#666"
          />
        </>
      )}

      <TouchableOpacity
        testID="edit-item-save"
        accessibilityRole="button"
        style={[styles.button, saving && styles.buttonDisabled]}
        onPress={handleUpdate}
        disabled={saving}
        accessibilityState={{ disabled: saving, busy: saving }}
      >
        {saving ? <ActivityIndicator color="#000" /> : <Text style={styles.buttonText}>Guardar</Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16, backgroundColor:'#000' },
  label: { color:'#fff', marginTop:12 },
  input: { borderWidth:1, borderColor:'#444', color:'#fff', padding:8, marginTop:4, borderRadius:4 },
  button: { backgroundColor:'#b388ff', padding:12, borderRadius:6, marginTop:20, alignItems:'center' },
  buttonText: { color:'#000', fontWeight:'bold' },
  buttonDisabled: { opacity: 0.6 },
  center: { justifyContent: 'center', alignItems: 'center' },
});