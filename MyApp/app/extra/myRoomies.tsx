import React, { useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import AdultSheet from '../../components/roomies/AdultSheet';
import MyListingCard from '../../components/roomies/MyListingCard';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { useUser } from '../../context/UserContext';
import { useAdultGate } from '../../hooks/useAdultGate';
import { useMyListings } from '../../hooks/useMyListings';
import { HousingRuleError, type HousingListing } from '../../services/housingService';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import { countsAsActive, MAX_ACTIVE_LISTINGS, type ListingAction } from '../../utils/housing';

export default function MyRoomiesScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user } = useUser();
  const { listings, loading, error, busyId, load, reload, run } = useMyListings(user?.id);
  const { guard, checking, sheet } = useAdultGate(user?.id);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const execute = async (listingId: string, action: Exclude<ListingAction, 'edit'>) => {
    try {
      await run(listingId, action);
    } catch (e) {
      if (e instanceof HousingRuleError) {
        Alert.alert('No se pudo', e.message);
        return;
      }
      logError('Error actualizando el anuncio', e);
      Alert.alert('No se pudo', 'Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  const onAction = (listing: HousingListing, action: ListingAction) => {
    if (action === 'edit') {
      router.push({ pathname: '/extra/publishRoomie', params: { listingId: listing.id } });
    } else if (action === 'delete') {
      Alert.alert('¿Borrar esta publicación?', 'También se borran sus fotos. No se puede deshacer.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => execute(listing.id, action) },
      ]);
    } else {
      void execute(listing.id, action);
    }
  };

  const publish = () => guard(() => router.push('/extra/publishRoomie'));
  const active = listings.filter((listing) => countsAsActive(listing)).length;

  const renderEmpty = () => {
    if (loading) return <CardListSkeleton label="Cargando tus anuncios" height={220} count={2} testID="my-roomies-loading" />;
    if (error) return <ErrorState message={error} onRetry={reload} />;
    return (
      <EmptyState
        testID="my-roomies-empty"
        icon="bed-outline"
        message="Aún no has publicado nada."
        action={{ label: 'Publicar', onPress: publish }}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          extraData={busyId}
          renderItem={({ item }) => (
            <MyListingCard listing={item} busy={busyId !== null} onAction={(action) => onAction(item, action)} />
          )}
          contentContainerStyle={[styles.list, { paddingBottom: bottom + spacing.xl }]}
          ListHeaderComponent={
            <View style={styles.header}>
              <AppText color={colors.textMuted} testID="my-roomies-count">
                {loading ? '' : `${active} de ${MAX_ACTIVE_LISTINGS} activas`}
              </AppText>
              <Button title="Mis hábitos" variant="secondary" onPress={() => router.push('/extra/roomieHabits')} />
              {/* Si falla al actualizar, lo que ya se veía se queda. */}
              {!!error && listings.length > 0 && (
                <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
                  {error}
                </AppText>
              )}
            </View>
          }
          ListEmptyComponent={renderEmpty()}
          ListFooterComponent={
            listings.length > 0 ? <Button title="Publicar" icon="add" size="large" loading={checking} onPress={publish} /> : undefined
          }
        />
      </MaxWidthContainer>
      <AdultSheet {...sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { gap: spacing.lg, padding: spacing.lg },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
});
