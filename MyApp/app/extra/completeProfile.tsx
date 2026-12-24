import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import CampusPicker, { CampusValue } from '../../components/profile/CampusPicker';
import OriginStatePicker from '../../components/profile/OriginStatePicker';
import InterestChips from '../../components/profile/InterestChips';
import { useUser } from '../../context/UserContext';
import { updateUserProfile } from '../../services/profileService';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';

import { logError } from '../../services/monitoring';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, userProfile, refreshProfile } = useUser();

  const [name, setName] = useState('');
  const [campus, setCampus] = useState<CampusValue>({
    campusId: userProfile?.campusId ?? null,
    university: userProfile?.university ?? '',
  });
  const [originState, setOriginState] = useState(userProfile?.originState ?? '');
  const [interests, setInterests] = useState<string[]>(userProfile?.interests ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Con Apple el nombre se guarda después de crear la sesión: se vuelve a leer antes de pedirlo.
  useEffect(() => {
    refreshProfile();
    // Solo al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const needsName = !userProfile?.name;

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(drawer)/(tabs)/feed');
  }, [router]);

  const save = async () => {
    if (!user) return;
    if (needsName && !name.trim()) {
      setError('Escribe tu nombre para que te reconozcan.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateUserProfile(user.id, {
        ...(needsName ? { name: name.trim() } : {}),
        campusId: campus.campusId,
        university: campus.university,
        originState,
        interests,
      });
      await refreshProfile();
      leave();
    } catch (e) {
      if (e instanceof ObjectionableContentError) {
        setError(e.message);
      } else {
        logError('Error al completar el perfil', e);
        setError('No pudimos guardar tu perfil. Intenta de nuevo.');
      }
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <MaxWidthContainer>
        <ScrollView
          testID="complete-profile"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 },
          ]}
        >
          <TouchableOpacity
            testID="complete-profile-skip"
            accessibilityRole="button"
            style={styles.skip}
            onPress={leave}
            disabled={saving}
          >
            <Text style={styles.skipText}>Ahora no</Text>
          </TouchableOpacity>

          <Text style={styles.title} accessibilityRole="header">Encuentra foráneos como tú</Text>
          <Text style={styles.intro}>
            Con esto te sugerimos gente de tu campus y de tu tierra, y te mostramos lugares cerca.
          </Text>

          {needsName && (
            <View style={styles.nameField}>
              <Text style={styles.label}>Tu nombre</Text>
              <TextInput
                testID="complete-profile-name"
                accessibilityLabel="Tu nombre"
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Nombre completo"
                placeholderTextColor="#aaa"
                maxLength={PROFILE_NAME_MAX_LENGTH}
              />
            </View>
          )}

          <CampusPicker testID="complete-profile-campus" value={campus} onChange={setCampus} />
          <OriginStatePicker testID="complete-profile-state" value={originState} onChange={setOriginState} />

          <Text style={styles.label}>¿Qué te gusta?</Text>
          <InterestChips
            testIDPrefix="complete-profile-interest"
            selected={interests}
            onChange={setInterests}
          />

          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color="#aaa" />
            <Text style={styles.noticeText}>
              Otros estudiantes verán tu campus, tu estado y tus intereses. Puedes dejar de aparecer en
              sugerencias desde Configuración.
            </Text>
          </View>

          <View style={styles.spacer} />
          {!!error && (
            <Text style={styles.error} accessibilityRole="alert" testID="complete-profile-error">
              {error}
            </Text>
          )}
          <TouchableOpacity
            testID="complete-profile-save"
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            style={[styles.save, saving && styles.disabled]}
            onPress={save}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#121212" />
            ) : (
              <Text style={styles.saveText}>Guardar y continuar</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#121212' },
  content: { flexGrow: 1, paddingHorizontal: 20 },
  skip: { alignSelf: 'flex-end', minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
  skipText: { color: '#bb86fc', fontSize: 16, fontWeight: '700' },
  title: { color: '#fff', fontSize: 28, fontWeight: '700', marginTop: 8 },
  intro: { color: '#ccc', fontSize: 16, lineHeight: 22, marginTop: 12, marginBottom: 20 },
  nameField: { marginBottom: 16 },
  label: { color: '#ccc', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#1e1e1e',
    color: '#fff',
    fontSize: 16,
  },
  notice: { flexDirection: 'row', alignItems: 'flex-start' },
  noticeText: { flex: 1, marginLeft: 10, color: '#bbb', fontSize: 14, lineHeight: 19 },
  spacer: { flexGrow: 1, minHeight: 20 },
  error: { color: '#ff8a80', fontSize: 14, marginBottom: 10 },
  save: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#bb86fc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#121212', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
