import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import AdultSheet from '../../components/roomies/AdultSheet';
import FiltersModal, { NO_FILTERS, type RoomieFilters } from '../../components/roomies/FiltersModal';
import RoomieCard from '../../components/roomies/RoomieCard';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import SelectField from '../../components/ui/SelectField';
import { useUser } from '../../context/UserContext';
import { useAdultGate } from '../../hooks/useAdultGate';
import { useCampuses } from '../../hooks/useCampuses';
import { useRoomies } from '../../hooks/useRoomies';
import { campusLabel } from '../../services/campusService';
import type { ListingFilters } from '../../services/housingService';
import { colors, shadows, spacing } from '../../theme';

export default function RoomiesScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user, userProfile, loading: userLoading } = useUser();
  const isGuest = !!user?.is_anonymous;
  const { campuses, loading: campusesLoading, error: campusesError, reload: reloadCampuses } = useCampuses();
  const { guard, checking, sheet } = useAdultGate(user?.id);
  const [filters, setFilters] = useState<RoomieFilters>({ ...NO_FILTERS, campusId: null });
  const [filtersOpen, setFiltersOpen] = useState(false);

  const campusId = filters.campusId ?? userProfile?.campusId ?? null;
  const { kind, maxPriceMxn, availableBy } = filters;
  const query = useMemo(
    (): ListingFilters | null =>
      campusId
        ? {
            campusId,
            kind: kind ?? undefined,
            maxPriceMxn: maxPriceMxn ?? undefined,
            availableBy: availableBy ?? undefined,
          }
        : null,
    [campusId, kind, maxPriceMxn, availableBy]
  );
  const { listings, matches, hasHabits, loading, refreshing, error, load, reload, refresh } = useRoomies(
    isGuest ? null : user?.id,
    query,
    filters.sort
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (isGuest) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState icon="bed-outline" message="Crea una cuenta para ver roomies y vivienda." testID="roomies-guest" />
      </View>
    );
  }

  const activeFilters = [kind, maxPriceMxn, availableBy].filter(Boolean).length;
  const campus = campuses.find((item) => item.id === campusId);
  const publish = (as?: 'seeking') =>
    guard(() => router.push({ pathname: '/extra/publishRoomie', params: { kind: as, campusId } }));
  const clearFilters = () => setFilters({ ...NO_FILTERS, campusId });

  const renderBody = () => {
    if (!campusId) {
      if (campusesError) return <ErrorState message={campusesError} onRetry={reloadCampuses} />;
      if (campusesLoading || userLoading) return <CardListSkeleton label="Cargando campus" height={340} count={2} />;
      return (
        <View style={styles.noCampus} testID="roomies-no-campus">
          <EmptyState icon="school-outline" message="Elige tu campus para ver cuartos y roomies cerca." />
          <SelectField
            label="Campus"
            icon="school-outline"
            value=""
            options={[
              { value: '', label: 'Elegir campus' },
              ...campuses.map((item) => ({ value: item.id, label: campusLabel(item) })),
            ]}
            onChange={(value) => value && setFilters((current) => ({ ...current, campusId: value }))}
            testID="roomies-campus"
          />
        </View>
      );
    }

    const renderEmpty = () => {
      if (loading) return <CardListSkeleton label="Cargando publicaciones" height={340} count={2} testID="roomies-loading" />;
      if (error) return <ErrorState message={error} onRetry={reload} />;
      return activeFilters > 0 ? (
        <EmptyState
          testID="roomies-no-results"
          icon="options-outline"
          message="Nada coincide con tus filtros."
          action={{ label: 'Quitar filtros', onPress: clearFilters }}
        />
      ) : (
        <EmptyState
          testID="roomies-empty"
          icon="bed-outline"
          message="Aún no hay publicaciones en este campus. Cuenta qué buscas para que te encuentren."
          action={{ label: 'Publicar “Busco cuarto”', onPress: () => publish('seeking') }}
        />
      );
    };

    return (
      <>
        <FlatList
          testID="roomies-list"
          data={loading ? [] : listings}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <RoomieCard
              listing={item}
              level={matches.get(item.id)?.level}
              onPress={() => router.push({ pathname: '/extra/roomieDetail', params: { listingId: item.id } })}
            />
          )}
          contentContainerStyle={[styles.list, { paddingBottom: bottom + 104 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              {campus && (
                <AppText variant="caption" color={colors.textMuted}>
                  {`Cerca de ${campusLabel(campus)}`}
                </AppText>
              )}
              <View style={styles.actions}>
                <Button
                  title={activeFilters > 0 ? `Filtros (${activeFilters})` : 'Filtros'}
                  icon="options-outline"
                  variant="secondary"
                  onPress={() => setFiltersOpen(true)}
                  testID="roomies-filters"
                />
                <Button
                  title="Mis anuncios"
                  variant="secondary"
                  onPress={() => router.push('/extra/myRoomies')}
                  testID="roomies-mine"
                />
              </View>
              {/* Si falla al actualizar, lo que ya se veía se queda. */}
              {!!error && listings.length > 0 && (
                <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
                  {error}
                </AppText>
              )}
            </View>
          }
          ListEmptyComponent={renderEmpty()}
        />
        <View style={[styles.floating, { bottom: bottom + spacing.xl }]} pointerEvents="box-none">
          <Button
            title="Publicar"
            icon="add"
            variant="light"
            loading={checking}
            onPress={() => publish()}
            style={styles.publish}
            testID="roomies-publish"
          />
        </View>
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
      {filtersOpen && (
        <FiltersModal
          value={{ ...filters, campusId }}
          campuses={campuses}
          hasHabits={hasHabits}
          onApply={(next) => {
            setFilters(next);
            setFiltersOpen(false);
          }}
          onOpenHabits={() => {
            setFiltersOpen(false);
            router.push('/extra/roomieHabits');
          }}
          onClose={() => setFiltersOpen(false)}
        />
      )}
      <AdultSheet {...sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { justifyContent: 'center' },
  noCampus: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  list: { gap: spacing.lg, padding: spacing.lg },
  header: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  floating: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  publish: { minHeight: 52, boxShadow: shadows.floating },
});
