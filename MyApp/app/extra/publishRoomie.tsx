import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import ListingForm from '../../components/roomies/ListingForm';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { useUser } from '../../context/UserContext';
import { useCampuses } from '../../hooks/useCampuses';
import { createListing, getListing, updateListing, type HousingListing, type ListingInput } from '../../services/housingService';
import { logError } from '../../services/monitoring';
import { colors } from '../../theme';
import { LISTING_KINDS, type ListingKind } from '../../utils/housing';

/** Publicar un anuncio o, con `listingId`, editar uno propio. */
export default function PublishRoomieScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ listingId?: string; kind?: string; campusId?: string }>();
  const { user, userProfile } = useUser();
  const { campuses, loading: campusesLoading, error: campusesError, reload: reloadCampuses } = useCampuses();
  const [listing, setListing] = useState<HousingListing | null>(null);
  const [loading, setLoading] = useState(!!params.listingId);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    if (!params.listingId || !user) return;
    setLoading(true);
    setLoadError(false);
    try {
      const found = await getListing(params.listingId);
      setListing(found?.ownerId === user.id ? found : null);
    } catch (e) {
      logError('Error cargando el anuncio para editar', e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [params.listingId, user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (input: ListingInput) => {
    if (!user) throw new Error('Sin sesión');
    if (listing) await updateListing(user.id, listing, input);
    else await createListing(user.id, input);
  };

  const openMine = () => router.dismissTo('/extra/myRoomies');

  const renderBody = () => {
    if (loading || campusesLoading) {
      return <CardListSkeleton label="Cargando" height={96} rounded="photo" testID="publish-loading" />;
    }
    if (loadError) {
      return <ErrorState message="No pudimos cargar tu publicación. Revisa tu internet." onRetry={load} />;
    }
    if (campusesError) return <ErrorState message={campusesError} onRetry={reloadCampuses} />;
    if (params.listingId && !listing) {
      return (
        <EmptyState
          icon="eye-off-outline"
          message="Esta publicación ya no está disponible."
          action={{ label: 'Ver mis anuncios', onPress: openMine }}
        />
      );
    }
    const kind = LISTING_KINDS.includes(params.kind as ListingKind) ? (params.kind as ListingKind) : 'room';
    return (
      <ListingForm
        listing={listing ?? undefined}
        initialKind={kind}
        initialCampusId={params.campusId ?? userProfile?.campusId ?? ''}
        campuses={campuses}
        onSubmit={submit}
        onSaved={openMine}
        onOpenMine={openMine}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
