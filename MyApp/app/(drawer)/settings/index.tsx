import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Alert } from '../../../utils/alerts';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import ErrorState from '../../../components/common/ErrorState';
import ScreenHeader from '../../../components/navigation/ScreenHeader';
import AppText from '../../../components/ui/AppText';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import Field from '../../../components/ui/Field';
import { AppleConfirmationCanceledError, getCurrentUser } from '../../../services/auth';
import { logError } from '../../../services/monitoring';
import {
  getNotificationsEnabled,
  setNotificationsEnabled as saveNotificationsEnabled,
  getDiscoverable,
  setDiscoverable as saveDiscoverable,
  getAccountAccessInfo,
  deleteMyAccount,
} from '../../../services/settingsService';
import { colors, spacing } from '../../../theme';

type SettingProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID?: string;
};

function SwitchRow({ icon, title, hint, value, onChange, testID }: SettingProps) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={24} color={colors.primary} />
      <View style={styles.rowText}>
        <AppText variant="label">{title}</AppText>
        {!!hint && (
          <AppText variant="caption" color={colors.textMuted}>
            {hint}
          </AppText>
        )}
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={title}
        accessibilityHint={hint}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.outline, true: colors.primary }}
        ios_backgroundColor={colors.outline}
        thumbColor={colors.text}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [userId, setUserId] = useState<string | null>(null);
  const [hasPassword, setHasPassword] = useState(true);

  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [discoverable, setDiscoverable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // Ya canceló la confirmación de Apple y se le explicó: el siguiente toque borra sin ella.
  const [skipApple, setSkipApple] = useState(false);

  // Cargar preferencias del usuario
  const loadUserPreferences = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const user = await getCurrentUser();
      // Sin red y con la sesión vencida llega vacío: enseñar los ajustes sería mentir.
      if (!user) {
        setLoadFailed(true);
        return;
      }
      setUserId(user.id);
      const [enabled, visible, access] = await Promise.all([
        getNotificationsEnabled(user.id),
        getDiscoverable(user.id),
        getAccountAccessInfo(),
      ]);
      setNotificationsEnabled(enabled);
      setDiscoverable(visible);
      setHasPassword(access.hasPassword);
    } catch (error) {
      logError('Error al cargar las preferencias', error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUserPreferences();
  }, [loadUserPreferences]);

  // Función para toggle de notificaciones
  const toggleNotifications = async (value: boolean) => {
    if (!userId) return;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setNotificationsEnabled(value);
      await saveNotificationsEnabled(userId, value);
    } catch (error) {
      logError('Error al actualizar la preferencia de notificaciones', error);
      setNotificationsEnabled(!value);
      Alert.alert('Error', 'No pudimos guardar el cambio. Intenta de nuevo.');
    }
  };

  const toggleDiscoverable = async (value: boolean) => {
    if (!userId) return;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setDiscoverable(value);
      await saveDiscoverable(userId, value);
    } catch (error) {
      logError('Error al actualizar «Aparecer en sugerencias»', error);
      // Es un ajuste de privacidad: que no crea que quedó apagado.
      setDiscoverable(!value);
      Alert.alert('Error', 'No pudimos guardar el cambio. Intenta de nuevo.');
    }
  };

  // Función para confirmar la eliminación de la cuenta
  const confirmDeleteAccount = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setDeleteModalVisible(true);
  };

  const closeDeleteModal = () => {
    // Con el borrado en curso ya no hay vuelta atrás.
    if (deleteLoading) return;
    setDeleteModalVisible(false);
    setPassword('');
    setDeleteError('');
    setSkipApple(false);
  };

  // Función para eliminar la cuenta
  const handleDeleteAccount = async () => {
    if (!userId || (hasPassword && !password)) return;

    setDeleteLoading(true);
    setDeleteError('');

    try {
      const { appleAccessRemains } = await deleteMyAccount(hasPassword ? password : undefined, { skipApple });
      setDeleteModalVisible(false);
      router.replace('/login');
      if (appleAccessRemains) {
        Alert.alert(
          'Tu cuenta se eliminó',
          'Falta quitar a Foreign de tu cuenta de Apple. En tu iPhone abre Ajustes, toca tu nombre, luego «Iniciar sesión con Apple», elige Foreign y toca Eliminar.'
        );
      }
    } catch (error) {
      if (error instanceof AppleConfirmationCanceledError) {
        setSkipApple(true);
        setDeleteError(
          'No confirmaste con Apple y tu cuenta sigue aquí. Si tocas Eliminar otra vez, la borraremos sin esa confirmación y tendrás que quitar a Foreign de tu cuenta de Apple en los Ajustes de tu iPhone.'
        );
        return;
      }
      logError('Error al eliminar la cuenta', error);
      setDeleteError(
        error instanceof Error && error.message === 'Contraseña incorrecta.'
          ? 'Contraseña incorrecta.'
          : 'No se pudo eliminar la cuenta. Inténtalo de nuevo.'
      );
    } finally {
      setDeleteLoading(false);
    }
  };

  const canConfirmDelete = !hasPassword || !!password;

  const renderContent = () => {
    if (loading) {
      return (
        <View style={styles.skeleton}>
          <CardListSkeleton label="Cargando configuración" height={96} count={3} />
        </View>
      );
    }
    if (loadFailed) {
      return <ErrorState message="No pudimos cargar tu configuración." onRetry={loadUserPreferences} />;
    }
    return (
      <>
        <View style={styles.section}>
          <AppText variant="headline" accessibilityRole="header">
            Privacidad
          </AppText>
          <Card style={styles.card}>
            <SwitchRow
              testID="settings-notifications"
              icon="notifications-outline"
              title="Notificaciones"
              value={notificationsEnabled}
              onChange={toggleNotifications}
            />
            <SwitchRow
              testID="settings-discoverable"
              icon="people-outline"
              title="Aparecer en sugerencias"
              hint="Si lo apagas, no saldrás en «Foráneos como tú» ni en la lista para agregar amigos. Lo que publiques se sigue viendo."
              value={discoverable}
              onChange={toggleDiscoverable}
            />
          </Card>
        </View>

        <View style={styles.section}>
          <AppText variant="headline" accessibilityRole="header">
            Cuenta
          </AppText>
          <Card>
            <Pressable
              testID="settings-blocked-users"
              accessibilityRole="button"
              accessibilityLabel="Usuarios bloqueados"
              onPress={() => router.push('/extra/blockedUsers')}
              style={({ pressed }) => [styles.row, styles.link, pressed && styles.pressed]}
            >
              <Ionicons name="ban-outline" size={24} color={colors.primary} />
              <AppText variant="label" style={styles.rowText}>
                Usuarios bloqueados
              </AppText>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          </Card>
        </View>

        <View style={styles.section}>
          <Button
            testID="settings-delete-account"
            title="Eliminar cuenta"
            icon="trash-outline"
            variant="danger"
            onPress={confirmDeleteAccount}
          />
          <AppText variant="caption" color={colors.textMuted} style={styles.centered}>
            Borra para siempre tu cuenta y todos tus datos.
          </AppText>
        </View>
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        <ScreenHeader title="Configuración" onBack={() => router.back()} />
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}>
          {renderContent()}
        </ScrollView>
      </MaxWidthContainer>

      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteModal}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <KeyboardAvoidingView style={styles.scrim} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.dialogArea} keyboardShouldPersistTaps="handled">
            <Card style={styles.dialog}>
              <AppText variant="title" accessibilityRole="header">
                Eliminar cuenta
              </AppText>
              <AppText color={colors.textMuted}>
                Esta acción no se puede deshacer. Todos tus datos, publicaciones y conexiones serán eliminados
                permanentemente.
              </AppText>
              {hasPassword && (
                <Field
                  testID="settings-delete-password"
                  label="Escribe tu contraseña para confirmar"
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="current-password"
                  value={password}
                  onChangeText={setPassword}
                  style={styles.input}
                />
              )}
              {!!deleteError && (
                <AppText variant="detail" color={colors.pink} accessibilityRole="alert">
                  {deleteError}
                </AppText>
              )}
              <View style={styles.dialogButtons}>
                <Button
                  testID="settings-delete-confirm"
                  title="Eliminar"
                  variant="danger"
                  loading={deleteLoading}
                  disabled={!canConfirmDelete}
                  onPress={handleDeleteAccount}
                />
                <Button title="Cancelar" variant="secondary" disabled={deleteLoading} onPress={closeDeleteModal} />
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
  /** `CardListSkeleton` ya trae el margen de la pantalla. */
  skeleton: { marginHorizontal: -spacing.lg },
  section: { gap: spacing.md },
  card: { paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  link: { minHeight: 64 },
  rowText: { flex: 1, gap: spacing.xs },
  pressed: { opacity: 0.75 },
  centered: { textAlign: 'center' },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  dialogArea: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  dialog: { width: '100%', maxWidth: 480, gap: spacing.lg, padding: spacing.xl },
  input: { backgroundColor: colors.background },
  dialogButtons: { gap: spacing.sm },
});
