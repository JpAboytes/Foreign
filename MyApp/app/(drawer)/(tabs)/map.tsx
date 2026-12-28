import React, { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { Dimensions, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useMapData } from '../../../hooks/useMapData';
import { useMapFilters } from '../../../hooks/useMapFilters';
import { useUserLocation } from '../../../hooks/useUserLocation';
import { usePlaceDetail } from '../../../hooks/usePlaceDetail';
import { useAddPlace } from '../../../hooks/useAddPlace';
import { useRaiteFlow } from '../../../hooks/useRaiteFlow';
import { useModeration } from '../../../hooks/useModeration';
import { raitesEnabled } from '../../../utils/features';
import { filterPlaces } from '../../../utils/places';
import { colors, shadows, spacing } from '../../../theme';
import { mapStyle } from '../../../theme/mapStyle';
import ErrorState from '../../../components/common/ErrorState';
import MapWebFallback from '../../../components/map/MapWebFallback';
import MapFilters from '../../../components/map/MapFilters';
import MapNotice from '../../../components/map/MapNotice';
import PlaceCard from '../../../components/map/PlaceCard';
import PlaceMarker from '../../../components/map/PlaceMarker';
import UserMarker from '../../../components/map/UserMarker';
import { usePillTabBarHeight } from '../../../components/navigation/PillTabBar';
import Button from '../../../components/ui/Button';
import IconButton from '../../../components/ui/IconButton';
import Skeleton, { SkeletonGroup } from '../../../components/ui/Skeleton';
import RaiteRouteOverlay from '../../../components/map/RaiteRouteOverlay';
import PlaceDetailModal from '../../../components/map/PlaceDetailModal';
import AddPlaceModal from '../../../components/map/AddPlaceModal';
import RaiteRequestDialog from '../../../components/map/RaiteRequestDialog';
import RaiteAlertModal from '../../../components/map/RaiteAlertModal';

// Sin ubicación ni campus se muestra el país completo.
const MEXICO_REGION = { latitude: 23.8, longitude: -102.3, latitudeDelta: 24, longitudeDelta: 24 };

const LATITUDE_DELTA = 0.0922;
const { width, height } = Dimensions.get('window');
const LONGITUDE_DELTA = (LATITUDE_DELTA * width) / height;

const regionAround = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({
  latitude,
  longitude,
  latitudeDelta: LATITUDE_DELTA,
  longitudeDelta: LONGITUDE_DELTA,
});

export default function MapScreen() {
  const router = useRouter();
  const mapRef = useRef<MapView>(null);
  const reduceMotion = useReducedMotion();
  const tabBarHeight = usePillTabBarHeight();

  const { location: userLocation, status: locationStatus, request: requestLocation } = useUserLocation();
  const data = useMapData(userLocation, locationStatus);
  const { currentUserId, friendIds } = data;
  const filters = useMapFilters();
  const place = usePlaceDetail();
  const add = useAddPlace(currentUserId, data.fetchLocationsAgain);
  const raite = useRaiteFlow(currentUserId, userLocation);
  const raiteRequests = raite.friendRaiteRequests.length;
  const { openReportMenu } = useModeration(currentUserId);

  const places = filterPlaces(data.locations, {
    scope: filters.scope,
    category: filters.category,
    userId: currentUserId,
    friendIds,
    university: data.university,
    center: data.center,
  });
  // Tras cambiar de filtro o actualizar, la tarjeta solo sigue si el lugar sigue en el mapa.
  const selectedPlace = places.find((item) => item.id === place.selectedPlace?.id) ?? null;

  // Si la ubicación llega con el mapa ya abierto («Activar»), se mueve hacia ella.
  const mapOpened = useRef(false);
  useEffect(() => {
    if (userLocation && mapOpened.current) mapRef.current?.animateToRegion(regionAround(userLocation), reduceMotion ? 0 : 500);
  }, [userLocation, reduceMotion]);

  // «Pedir raite» desde Raites necesita la ubicación. Mientras el mapa apenas la está pidiendo, no se pide dos veces.
  useEffect(() => {
    // Una tarjeta abierta esconde el aviso de ubicación.
    if (raite.askedAt) place.clearPlace();
    if (raite.waitingForLocation && locationStatus !== 'loading') void requestLocation();
    // Solo al llegar desde Raites: si la persona dice que no, queda el aviso con «Activar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raite.askedAt]);

  // Early return for web platform
  if (Platform.OS === 'web') {
    return <MapWebFallback />;
  }

  if (data.error && data.locations.length === 0) {
    return (
      <View style={styles.screen}>
        <ErrorState message={data.error} onRetry={data.reload} />
      </View>
    );
  }

  if (!data.ready) {
    return (
      <SkeletonGroup label="Cargando mapa" testID="map-loading" style={styles.screen}>
        <Skeleton height={height} rounded="small" />
      </SkeletonGroup>
    );
  }

  const start = userLocation ?? data.campus;

  const locationMessage =
    locationStatus === 'unavailable'
      ? 'No pudimos obtener tu ubicación. Revisa que esté encendida.'
      : raite.waitingForLocation
        ? 'Activa tu ubicación para pedir raite: tus amigos ven de dónde sales.'
        : data.campus
          ? 'Mostrando tu campus. Activa tu ubicación para ver lo que tienes cerca.'
          : 'Activa tu ubicación o elige tu campus en tu perfil para ver lugares cerca.';

  const emptyMessage =
    filters.category
      ? 'No hay lugares de esa categoría aquí.'
      : filters.scope === 'friends'
        ? 'Tus amigos todavía no agregan lugares.'
        : filters.scope === 'university' && !data.university
          ? 'Elige tu campus en tu perfil para ver lo que recomienda tu uni.'
          : 'Agrega el primero y ayúdale a quien llegue después.';

  // El raite sale de donde estás: sin ubicación no se puede pedir.
  const onRaitePress = () => {
    if (!userLocation && !raite.isRaiteActive) {
      requestLocation();
      return;
    }
    raite.toggleRaiteMode();
  };

  return (
    <View style={styles.screen}>
      <MapView
        ref={mapRef}
        style={styles.fill}
        provider={PROVIDER_GOOGLE}
        initialRegion={start ? regionAround(start) : MEXICO_REGION}
        // El logotipo de Google debe verse completo, arriba de la barra.
        mapPadding={{ top: 0, left: 0, right: 0, bottom: tabBarHeight }}
        toolbarEnabled={false}
        onMapReady={() => {
          mapOpened.current = true;
        }}
        onLongPress={add.handleLongPress}
        onPress={(event) => {
          if (raite.isRaiteActive) raite.handleMapPress(event);
          // Tocar un lugar también llega aquí: no debe cerrar su propia tarjeta.
          else if (event.nativeEvent.action !== 'marker-press') place.clearPlace();
        }}
        customMapStyle={mapStyle}
      >
        {userLocation && <UserMarker coordinate={userLocation} />}

        {places.map((loc) => (
          <PlaceMarker
            key={loc.id}
            place={loc}
            selected={loc.id === selectedPlace?.id}
            onPress={() => place.selectPlace(loc)}
          />
        ))}

        {raite.isRaiteActive && raite.selectedRaitePlace && (
          <Marker coordinate={raite.selectedRaitePlace} pinColor={colors.pink} title="Destino del raite" />
        )}

        {raite.selectedFriendRaite && userLocation && (
          <RaiteRouteOverlay from={userLocation} to={raite.selectedFriendRaite.to} />
        )}
      </MapView>

      <View style={styles.top} pointerEvents="box-none">
        <MapFilters
          {...filters}
          action={
            <IconButton
              testID="map-add-place"
              icon={add.isAddingPlace ? 'close' : 'add'}
              variant={add.isAddingPlace ? 'light' : 'primary'}
              size={52}
              accessibilityLabel={add.isAddingPlace ? 'Cancelar agregar lugar' : 'Agregar lugar'}
              onPress={add.toggleAddingPlace}
            />
          }
        />
        {data.isLoading && <MapNotice testID="map-searching" message="Buscando lugares…" />}
        {/* Con una tarjeta abierta no caben los dos en un teléfono chico. */}
        {!userLocation && !data.campusFailed && !selectedPlace && (
          <MapNotice
            testID="map-location-notice"
            message={locationMessage}
            action={{ label: 'Activar', onPress: requestLocation }}
          />
        )}
        {add.isAddingPlace && (
          <MapNotice testID="map-add-hint" message="Mantén presionado el mapa en el punto donde está el lugar." />
        )}
        {raite.isRaiteActive && !raite.selectedRaitePlace && (
          <MapNotice testID="map-raite-hint" message="Toca en el mapa a dónde vas y elige a quién le pides raite." />
        )}
        {data.campusFailed && !data.error && (
          <MapNotice message="No pudimos cargar tu campus." action={{ label: 'Reintentar', onPress: data.reload }} />
        )}
        {data.error && <MapNotice message={data.error} action={{ label: 'Reintentar', onPress: data.reload }} />}
        {raiteRequests > 0 && !(raitesEnabled() && raite.isRaiteActive) && (
          <Button
            icon="car-outline"
            title={raiteRequests === 1 ? '1 solicitud de raite' : `${raiteRequests} solicitudes de raite`}
            onPress={raite.openFirstRequest}
            style={styles.floating}
          />
        )}
      </View>

      <View style={[styles.bottom, { bottom: tabBarHeight + spacing.sm }]} pointerEvents="box-none">
        {/* Con Raites encendido se pide desde ahí y aquí solo se cancela. */}
        {(!raitesEnabled() || raite.isRaiteActive) && (
          <Button
            testID="map-raite"
            icon={raite.isRaiteActive ? 'close' : 'car-outline'}
            title={raite.isRaiteActive ? 'Cancelar raite' : 'Pedir raite'}
            variant={raite.isRaiteActive ? 'danger' : 'dark'}
            onPress={onRaitePress}
            style={styles.floating}
          />
        )}
        {selectedPlace ? (
          <PlaceCard
            place={selectedPlace}
            isOwn={selectedPlace.createdBy === currentUserId}
            userLocation={userLocation}
            onPress={place.openDetail}
          />
        ) : (
          !data.isLoading &&
          places.length === 0 &&
          !add.isAddingPlace &&
          !raite.isRaiteActive && (
            <MapNotice testID="map-empty" title="Todavía no hay lugares aquí" message={emptyMessage} />
          )
        )}
      </View>

      {/* --- MODALES --- */}
      <PlaceDetailModal
        visible={place.detailVisible && !!selectedPlace}
        place={selectedPlace}
        isOwn={selectedPlace?.createdBy === currentUserId}
        onClose={place.closeDetail}
        onViewAuthor={() => {
          place.closeDetail();
          if (selectedPlace) router.push(`/extra/friendProfile?uid=${selectedPlace.createdBy}`);
        }}
        onReport={() => {
          if (selectedPlace) openReportMenu('map_location', selectedPlace.id, 'Reportar lugar');
        }}
      />

      <AddPlaceModal
        visible={add.formVisible}
        draft={add.draft}
        onChange={add.updateDraft}
        onPickImages={add.pickImages}
        onCancel={add.cancel}
        onSave={add.save}
        saving={add.saving}
        error={add.error}
      />

      <RaiteRequestDialog
        step={
          raite.friendSelectionModalVisible
            ? 'friends'
            : raite.raiteConfirmModalVisible && raite.selectedRaitePlace
              ? 'destination'
              : null
        }
        friends={data.friends}
        friendsStatus={data.friendsStatus}
        onRetryFriends={data.reload}
        selectedFriends={raite.selectedFriends}
        onToggle={raite.toggleFriendSelection}
        onConfirmDestination={raite.confirmRaiteRequest}
        onCancelDestination={raite.cancelRaiteRequest}
        onCloseDestination={raite.closeRaiteConfirm}
        onCancelFriends={() => raite.setFriendSelectionModalVisible(false)}
        onSend={raite.sendRaiteRequest}
        sending={raite.busy}
      />

      <RaiteAlertModal
        visible={raite.raiteAlertModalVisible}
        friendName={raite.selectedFriendRaite ? raite.selectedFriendRaite.friendName : null}
        onReject={raite.rejectRaiteAlert}
        onAccept={raite.handleAcceptRaite}
        onViewRoute={() => raite.setRaiteAlertModalVisible(false)}
        accepting={raite.busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  top: { position: 'absolute', top: spacing.sm, left: 0, right: 0, gap: spacing.md },
  bottom: { position: 'absolute', left: 0, right: 0, gap: spacing.md },
  floating: { alignSelf: 'flex-end', marginHorizontal: spacing.lg, boxShadow: shadows.floating },
});
