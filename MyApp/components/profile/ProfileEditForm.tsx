import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import CampusPicker, { CampusValue } from './CampusPicker';
import OriginStatePicker from './OriginStatePicker';
import InterestChips from './InterestChips';
import { UserProfile } from '../../services/userService';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';
import { spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Field from '../ui/Field';

interface ProfileEditFormProps {
  profile: UserProfile;
  onSave: (updates: Partial<UserProfile>) => Promise<void>;
  onCancel: () => void;
  /** Cierra la edición y abre la solicitud de universidad. */
  onRequestUniversity?: (name: string) => void;
}

export default function ProfileEditForm({ 
  profile, 
  onSave, 
  onCancel,
  onRequestUniversity,
}: ProfileEditFormProps) {
  const [name, setName] = useState(profile.name || '');
  const [campus, setCampus] = useState<CampusValue>({
    campusId: profile.campusId ?? null,
    university: profile.university || '',
  });
  const [originState, setOriginState] = useState(profile.originState || '');
  const [origin, setOrigin] = useState(profile.origin || '');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    profile.interests || []
  );
  
  const [saving, setSaving] = useState(false);

  const fields = { name: name.trim(), campus, originState, origin: origin.trim(), interests: selectedInterests };
  type FieldName = keyof typeof fields;
  // Lo que había al abrir. Solo se manda lo que cambió: el perfil en pantalla puede ser de antes y regresaría lo que se
  // guardó en otra. Lo que ya se intentó guardar también va, porque pudo haber llegado aunque la app no se enterara.
  const [initial] = useState(fields);
  const tried = useRef(new Set<FieldName>());
  const changed = (Object.keys(fields) as FieldName[]).filter(
    (field) => tried.current.has(field) || JSON.stringify(fields[field]) !== JSON.stringify(initial[field])
  );

  // La solicitud va en otra pantalla y este formulario la taparía: hay que cerrarlo.
  const requestUniversity = (typed: string) => {
    if (changed.length === 0) {
      onRequestUniversity?.(typed);
      return;
    }
    Alert.alert('¿Salir sin guardar?', 'Se perderán los cambios de tu perfil.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => onRequestUniversity?.(typed) },
    ]);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Escribe tu nombre');
      return;
    }
    
    setSaving(true);
    changed.forEach((field) => tried.current.add(field));
    const updates: Partial<UserProfile> = Object.assign(
      {},
      ...changed.map((field) => (field === 'campus' ? campus : { [field]: fields[field] }))
    );
    await onSave(updates);
    setSaving(false);
  };
  
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <AppText variant="headline" accessibilityRole="header">
        Información personal
      </AppText>
      <Field
        label="Nombre completo"
        value={name}
        onChangeText={setName}
        maxLength={PROFILE_NAME_MAX_LENGTH}
        placeholder="Tu nombre"
      />
      <CampusPicker
        testID="edit-profile-campus"
        value={campus}
        onChange={setCampus}
        onRequest={onRequestUniversity && requestUniversity}
      />
      <OriginStatePicker testID="edit-profile-state" value={originState} onChange={setOriginState} />
      <Field
        label="Ciudad de origen (opcional)"
        value={origin}
        onChangeText={setOrigin}
        placeholder="Ej. Hermosillo"
      />
      <AppText variant="headline" accessibilityRole="header">
        ¿Qué te gusta?
      </AppText>
      <InterestChips testIDPrefix="edit-profile-interest" selected={selectedInterests} onChange={setSelectedInterests} />
      <View style={styles.buttons}>
        <Button title="Cancelar" variant="secondary" disabled={saving} onPress={onCancel} style={styles.button} />
        <Button title="Guardar" loading={saving} onPress={handleSave} style={styles.button} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  buttons: { flexDirection: 'row', gap: spacing.md },
  button: { flex: 1 },
});
