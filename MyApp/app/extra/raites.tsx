import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Notice from '../../components/ui/Notice';
import RaiteCard from '../../components/raites/RaiteCard';
import { whenRaitesEnabled } from '../../components/raites/whenRaitesEnabled';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Field from '../../components/ui/Field';
import FilterPill from '../../components/ui/FilterPill';
import LinkRow from '../../components/ui/LinkRow';
import SelectField from '../../components/ui/SelectField';
import Skeleton, { SkeletonGroup } from '../../components/ui/Skeleton';
import { useUser } from '../../context/UserContext';
import { useRaites } from '../../hooks/useRaites';
import type { MyRaite } from '../../services/raiteTripService';
import { colors, shadows, spacing } from '../../theme';
import { departureDays, deviceTimeZone, formatDay } from '../../utils/raiteDates';
import { filterRaites, myRaiteLabel } from '../../utils/raiteLists';

type Tab = 'available' | 'mine';
type Row = Pick<MyRaite, 'trip'> & { tag?: string; mine?: boolean };

const ANY_DAY = '';

function RaitesScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user } = useUser();
  const isGuest = !!user?.is_anonymous;
  const { university, verification, request, available, mine, loading, refreshing, error, load, reload, refresh } = useRaites(
    isGuest ? null : user?.id,
  );
  const [tab, setTab] = useState<Tab>('available');
  const [city, setCity] = useState('');
  const [day, setDay] = useState(ANY_DAY);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const dayOptions = useMemo(
    () => [
      { value: ANY_DAY, label: 'Cualquier día' },
      ...departureDays(deviceTimeZone()).map((value) => ({ value, label: formatDay(value) })),
    ],
    [],
  );

  const sections = useMemo((): { title?: string; data: Row[] }[] => {
    if (!university) {
      const rows = mine.map((item) => ({ trip: item.trip, tag: myRaiteLabel(item), mine: item.seat === null }));
      return rows.length ? [{ title: 'Tus raites', data: rows }] : [];
    }
    if (tab === 'available') {
      const found = filterRaites(available, city, day);
      return found.length ? [{ data: found.map((trip) => ({ trip })) }] : [];
    }
    const rows = mine.map((item) => ({ trip: item.trip, tag: myRaiteLabel(item), mine: item.seat === null }));
    return [
      { title: 'Manejo yo', data: rows.filter((row) => row.mine) },
      { title: 'Voy de pasajero', data: rows.filter((row) => !row.mine) },
    ].filter((section) => section.data.length > 0);
  }, [university, tab, available, mine, city, day]);

  // El mapa ya sabe marcar el destino y elegir amigos; el número hace que cada toque vuelva a empezar.
  // `dismissTo` regresa al mapa que ya está abierto; `navigate` montaría otro encima.
  const askFriends = () =>
    router.dismissTo({ pathname: '/(drawer)/(tabs)/map', params: { askRaite: String(Date.now()) } });
  const publish = () => router.push('/extra/publishRaite');

  if (isGuest) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState icon="car-outline" message="Crea una cuenta para usar Raites." testID="raites-guest" />
      </View>
    );
  }

  const friendsRow = (
    <LinkRow
      icon="people-outline"
      title="Pedir raite"
      text="¿Lo necesitas ahorita? Avísales a tus amigos."
      accessibilityHint="Abre el mapa para marcar a dónde vas"
      testID="raites-ask-friends"
      onPress={askFriends}
    />
  );

  const renderBody = () => {
    if (loading) {
      return (
        <SkeletonGroup label="Cargando raites" testID="raites-loading" style={styles.padded}>
          <Skeleton height={56} rounded="card" />
          <Skeleton height={340} rounded="card" />
          <Skeleton height={340} rounded="card" />
        </SkeletonGroup>
      );
    }
    if (error && available.length === 0 && mine.length === 0) {
      return (
        <View style={styles.fill} testID="raites-error">
          <View style={styles.padded}>{friendsRow}</View>
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    // Con una verificación vencida o de un dominio retirado no hay raites nuevos, pero los propios se conservan.
    const lapsed = verification?.status === 'expired' || verification?.status === 'domain_removed';
    if (!university && !lapsed) {
      const invite = request
        ? request.email
          ? {
              testID: 'raites-in-review',
              icon: 'time-outline' as const,
              title: 'Estamos revisando tu universidad',
              text: 'Tu correo ya está confirmado. Cuando la activemos podrás ver, publicar y pedir raites. Te avisaremos.',
            }
          : {
              testID: 'raites-in-review',
              icon: 'time-outline' as const,
              title: 'Raites necesita un correo de tu universidad',
              text: 'Tu solicitud sigue en revisión. Cuando la activemos podrás verificar tu correo institucional, si ya lo tienes.',
            }
        : {
            testID: 'raites-unverified',
            icon: 'shield-checkmark-outline' as const,
            title: 'Raites entre estudiantes de tu uni',
            text: 'Para ver, publicar o pedir raites, primero verifica tu correo de la universidad.',
          };
      return (
        <View style={styles.fill} testID={invite.testID}>
          <View style={styles.padded}>{friendsRow}</View>
          <View style={[styles.fill, styles.centered, styles.invite]}>
            <Ionicons name={invite.icon} size={48} color={colors.primary} />
            <AppText variant="title" accessibilityRole="header" style={styles.center}>
              {invite.title}
            </AppText>
            <AppText style={styles.center}>{invite.text}</AppText>
            {request ? (
              <Button
                title="Ver mi solicitud"
                variant="secondary"
                testID="raites-request"
                onPress={() => router.push('/extra/universityRequest')}
              />
            ) : (
              <Button
                title="Verificar mi correo"
                testID="raites-verify"
                onPress={() => router.push('/extra/verifyUniversity')}
              />
            )}
          </View>
        </View>
      );
    }

    const renewCard = lapsed && (
      <Card style={styles.renew} testID="raites-lapsed">
        <Ionicons name="shield-outline" size={36} color={colors.primary} />
        <AppText variant="headline" accessibilityRole="header">
          {verification.status === 'expired'
            ? `Renueva tu correo de ${verification.university}`
            : 'Verifica otro correo de tu universidad'}
        </AppText>
        <AppText>
          {verification.status === 'expired'
            ? 'Tu verificación venció. Para ver, publicar o pedir más raites, confirma tu correo otra vez.'
            : `Ya no aceptamos el correo que usaste de ${verification.university}. Para ver, publicar o pedir más raites, verifica otro.`}
        </AppText>
        <Button
          title={verification.status === 'expired' ? 'Renovar mi correo' : 'Verificar mi correo'}
          testID="raites-verify"
          onPress={() => router.push('/extra/verifyUniversity')}
        />
      </Card>
    );

    const filtering = !!city.trim() || day !== ANY_DAY;
    return (
      <>
        <SectionList
          sections={sections}
          keyExtractor={(row) => row.trip.id}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          contentContainerStyle={[styles.list, { paddingBottom: bottom + 104 }]}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={
            <View style={styles.header}>
              {renewCard}
              {!!university && (
                <View style={styles.tabs} accessibilityRole="tablist">
                  <FilterPill
                    label="Disponibles"
                    selected={tab === 'available'}
                    onPress={() => setTab('available')}
                    testID="raites-tab-available"
                  />
                  <FilterPill
                    label="Mis raites"
                    selected={tab === 'mine'}
                    onPress={() => setTab('mine')}
                    testID="raites-tab-mine"
                  />
                </View>
              )}
              {!!university && tab === 'available' && (
                <View style={styles.filters}>
                  <View style={styles.filter}>
                    <Field
                      label="Buscar por ciudad"
                      hideLabel
                      placeholder="Ciudad"
                      value={city}
                      onChangeText={setCity}
                      autoCorrect={false}
                      returnKeyType="search"
                      testID="raites-city"
                    />
                  </View>
                  <View style={styles.filter}>
                    <SelectField
                      label="Fecha"
                      hideLabel
                      value={day}
                      options={dayOptions}
                      onChange={setDay}
                      testID="raites-day"
                    />
                  </View>
                </View>
              )}
              {friendsRow}
              {!!error && (
                <Notice icon="alert-circle-outline" tone="bad" title={error} testID="raites-refresh-error" />
              )}
            </View>
          }
          renderSectionHeader={({ section }) =>
            section.title ? (
              <AppText variant="headline" accessibilityRole="header" style={styles.sectionTitle}>
                {section.title}
              </AppText>
            ) : null
          }
          renderItem={({ item }) => (
            <RaiteCard
              trip={item.trip}
              tag={item.tag}
              mine={item.mine}
              testID={`raite-${item.trip.id}`}
              onPress={() => router.push({ pathname: '/extra/raiteDetail', params: { raiteId: item.trip.id } })}
            />
          )}
          ListEmptyComponent={
            university ? (
              <EmptyState
                icon="car-outline"
                testID="raites-empty"
                message={
                  tab === 'mine'
                    ? 'Todavía no publicas ni pides ningún raite.'
                    : filtering
                      ? 'No hay raites con esa búsqueda. Si tú vas, publica el tuyo.'
                      : 'Todavía no hay raites. Si vas a tu tierra, publica el tuyo.'
                }
              />
            ) : undefined
          }
        />
        {!!university && (
          <Button
            title="Publicar raite"
            icon="add"
            variant="light"
            testID="raites-publish"
            onPress={publish}
            style={[styles.publish, { bottom: bottom + spacing.xl }]}
          />
        )}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
    </View>
  );
}

export default whenRaitesEnabled(RaitesScreen);

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  padded: { gap: spacing.lg, padding: spacing.lg },
  invite: { gap: spacing.lg, padding: spacing.xl },
  renew: { gap: spacing.md, padding: spacing.xl - spacing.xs },
  list: { padding: spacing.md },
  header: { gap: spacing.md, paddingBottom: spacing.lg },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filter: { flexGrow: 1, flexBasis: 150 },
  sectionTitle: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  separator: { height: spacing.lg },
  publish: { position: 'absolute', alignSelf: 'center', minHeight: 52, boxShadow: shadows.floating },
});
