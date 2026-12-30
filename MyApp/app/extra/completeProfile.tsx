import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import CampusPicker, { CampusValue } from '../../components/profile/CampusPicker';
import OriginStatePicker from '../../components/profile/OriginStatePicker';
import InterestChips from '../../components/profile/InterestChips';
import { useUser } from '../../context/UserContext';
import { useMyUniversityRequest } from '../../hooks/useMyUniversityRequest';
import { updateUserProfile } from '../../services/profileService';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';
import { logError } from '../../services/monitoring';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import LinkRow from '../../components/ui/LinkRow';
import TextLink from '../../components/ui/TextLink';
import { colors, spacing } from '../../theme';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, userProfile, refreshProfile } = useUser();

  const [name, setName] = useState('');
  const [campus, setCampus] = useState<CampusValue>({
    campusId: userProfile?.campusId ?? null,
    university: userProfile?.university ?? '',
  });
  // Sin tocarlos se muestra lo guardado: el perfil se vuelve a leer al abrir y guardar no debe regresarlos a lo de antes.
  const [pickedState, setOriginState] = useState<string>();
  const [pickedInterests, setInterests] = useState<string[]>();
  const originState = pickedState ?? userProfile?.originState ?? '';
  const interests = pickedInterests ?? userProfile?.interests ?? [];
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Con Apple el nombre se guarda después de crear la sesión: se vuelve a leer antes de pedirlo.
  useEffect(() => {
    refreshProfile();
    // Solo al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La solicitud de universidad puede guardar el nombre o un campus: al volver no hay que pisarlos con lo de antes.
  const savedCampus = userProfile?.campusId ?? null;
  const savedUniversity = userProfile?.university ?? '';
  useEffect(() => {
    setCampus({ campusId: savedCampus, university: savedUniversity });
  }, [savedCampus, savedUniversity]);

  const isGuest = !!user?.is_anonymous;
  const { request } = useMyUniversityRequest(isGuest ? null : user?.id);
  const requestUniversity = (name?: string) =>
    router.push({ pathname: '/extra/requestUniversity', params: name ? { name } : {} });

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
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <MaxWidthContainer>
        <ScrollView
          testID="complete-profile"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xl },
          ]}
        >
          <View style={styles.skip}>
            <TextLink testID="complete-profile-skip" title="Ahora no" onPress={leave} disabled={saving} />
          </View>

          <AppText variant="title" accessibilityRole="header">
            Encuentra foráneos como tú
          </AppText>
          <AppText color={colors.textMuted}>
            Con esto te sugerimos gente de tu campus y de tu tierra, y te mostramos lugares cerca.
          </AppText>

          {needsName && (
            <Field
              testID="complete-profile-name"
              label="Tu nombre"
              value={name}
              onChangeText={setName}
              placeholder="Nombre completo"
              maxLength={PROFILE_NAME_MAX_LENGTH}
            />
          )}

          <CampusPicker
            testID="complete-profile-campus"
            value={campus}
            onChange={setCampus}
            onRequest={isGuest ? undefined : requestUniversity}
          />
          {!isGuest && !campus.campusId && request?.status === 'in_review' && (
            <LinkRow
              icon="time-outline"
              title="Tu universidad está en revisión"
              text="Ve tu solicitud."
              onPress={() => router.push('/extra/universityRequest')}
              testID="complete-profile-in-review"
            />
          )}
          {!isGuest && !campus.campusId && !!campus.university && request?.status !== 'in_review' && (
            <LinkRow
              icon="school-outline"
              title="Agrega tu universidad a Foreign"
              text="Todavía no está en la lista. Solicítala aquí."
              onPress={() => requestUniversity()}
              testID="complete-profile-request"
            />
          )}
          <OriginStatePicker testID="complete-profile-state" value={originState} onChange={setOriginState} />

          <View style={styles.group}>
            <AppText variant="label">¿Qué te gusta?</AppText>
            <InterestChips testIDPrefix="complete-profile-interest" selected={interests} onChange={setInterests} />
          </View>

          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
            <AppText variant="detail" color={colors.textMuted} style={styles.noticeText}>
              Otros estudiantes verán tu campus, tu estado y tus intereses. Puedes dejar de aparecer en
              sugerencias desde Configuración.
            </AppText>
          </View>

          <View style={styles.spacer} />
          {!!error && (
            <AppText
              variant="detail"
              color={colors.pink}
              accessibilityRole="alert"
              testID="complete-profile-error"
            >
              {error}
            </AppText>
          )}
          <Button
            testID="complete-profile-save"
            title="Guardar y continuar"
            size="large"
            loading={saving}
            onPress={save}
          />
        </ScrollView>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, gap: spacing.lg, paddingHorizontal: spacing.lg },
  skip: { alignSelf: 'flex-end' },
  group: { gap: spacing.sm },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  noticeText: { flex: 1 },
  spacer: { flexGrow: 1 },
});
