import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import AddDomainSheet from '../../../components/admin/AddDomainSheet';
import EmptyState from '../../../components/common/EmptyState';
import ErrorState from '../../../components/common/ErrorState';
import AppText from '../../../components/ui/AppText';
import Button from '../../../components/ui/Button';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import Notice from '../../../components/ui/Notice';
import { useAdminUniversities } from '../../../hooks/useAdminUniversities';
import { SAVE_FAILED } from '../../../hooks/useApproveUniversity';
import { removeUniversityDomain, type UniversityDomain } from '../../../services/adminUniversityService';
import { logError } from '../../../services/monitoring';
import { colors, radius, spacing } from '../../../theme';
import { Alert } from '../../../utils/alerts';
import { formatOrigin } from '../../../utils/profileOptions';
import { people } from '../../../utils/universityRequests';

const verified = (count: number): string => `${people(count)} ${count === 1 ? 'verificada' : 'verificadas'}`;

const removalWarning = (count: number): string => {
  if (count === 0) return 'Nadie se ha verificado con él. Ya no se podrá usar.';
  return `${people(count)} ${count === 1 ? 'perderá' : 'perderán'} la insignia y el acceso a Raites en este momento.`;
};

export default function UniversityDetailScreen() {
  const { shortName } = useLocalSearchParams<{ shortName: string }>();
  const { bottom } = useSafeAreaInsets();
  const { items, loading, refreshing, error, load, reload, refresh } = useAdminUniversities();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const university = items?.find((item) => item.shortName === shortName);

  const remove = async (domain: string) => {
    setRemoving(domain);
    try {
      await removeUniversityDomain(domain);
      await load();
    } catch (e) {
      logError('Error al retirar el dominio', e);
      Alert.alert(...SAVE_FAILED);
    } finally {
      setRemoving(null);
    }
  };

  const confirmRemove = ({ domain, verifiedCount }: UniversityDomain) =>
    Alert.alert(`¿Retirar ${domain}?`, removalWarning(verifiedCount), [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Retirar', style: 'destructive', onPress: () => void remove(domain) },
    ]);

  const renderBody = () => {
    if (loading) return <CardListSkeleton label="Cargando la universidad" height={72} testID="university-loading" />;
    if (!items) return <ErrorState message={error ?? ''} onRetry={reload} />;
    if (!university) {
      return (
        <View style={styles.centered}>
          <EmptyState icon="school-outline" message="Esta universidad ya no está en la lista." />
        </View>
      );
    }
    const { domains, campuses } = university;
    return (
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
        contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
      >
        {!!error && <Notice icon="alert-circle-outline" tone="bad" title={error} text="Lo que ves puede no estar al día." />}
        <AppText variant="title" accessibilityRole="header">
          {university.name}
        </AppText>
        <AppText variant="headline" accessibilityRole="header">
          Dominios aprobados
        </AppText>
        {domains.length === 0 && (
          <AppText color={colors.textMuted}>Sin dominio, nadie puede verificar su correo de {university.shortName}.</AppText>
        )}
        {domains.map((item) => (
          <View key={item.domain} style={styles.row}>
            <View style={styles.texts}>
              <AppText variant="label">{item.domain}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {verified(item.verifiedCount)}
              </AppText>
            </View>
            <Button
              title="Retirar"
              variant="secondary"
              accessibilityLabel={`Retirar ${item.domain}`}
              loading={removing === item.domain}
              disabled={removing !== null}
              onPress={() => confirmRemove(item)}
              testID={`remove-domain-${item.domain}`}
            />
          </View>
        ))}
        <Button title="Agregar dominio" icon="add" variant="secondary" size="large" onPress={() => setAdding(true)} testID="add-domain" />
        <AppText variant="headline" accessibilityRole="header" style={styles.heading}>
          Campus
        </AppText>
        {campuses.length === 0 && <AppText color={colors.textMuted}>Todavía no tiene campus.</AppText>}
        {campuses.map((item) => (
          <View key={item.id} accessible style={styles.row}>
            <Ionicons name="location-outline" size={24} color={colors.textMuted} />
            <View style={styles.texts}>
              <AppText variant="label">{item.campus}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {formatOrigin({ origin: item.city, originState: item.state })}
              </AppText>
            </View>
          </View>
        ))}
        {domains.length > 1 && (
          <AppText variant="detail" color={colors.textMuted}>
            Verificarse con cualquiera de los {domains.length === 2 ? 'dos' : domains.length} dominios da la misma insignia y los mismos
            raites.
          </AppText>
        )}
      </ScrollView>
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: shortName }} />
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
      <AddDomainSheet
        visible={adding}
        university={shortName}
        onClose={() => setAdding(false)}
        onAdded={() => {
          setAdding(false);
          void load();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center' },
  content: { gap: spacing.lg, padding: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  texts: { flex: 1, gap: spacing.xs },
  heading: { marginTop: spacing.sm },
});
