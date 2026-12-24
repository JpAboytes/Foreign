// MapScreen.tsx
import React, { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import {
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useMapData } from '../../../hooks/useMapData';
import { useMapFilters } from '../../../hooks/useMapFilters';
import { useUserLocation } from '../../../hooks/useUserLocation';
import { usePlaceDetail } from '../../../hooks/usePlaceDetail';
import { useAddPlace } from '../../../hooks/useAddPlace';
import { useRaiteFlow } from '../../../hooks/useRaiteFlow';
import { useModeration } from '../../../hooks/useModeration';
import { raitesEnabled } from '../../../utils/features';
import { getPinColor } from '../../../utils/mapPins';
import { filterPlaces } from '../../../utils/places';
import { mapStyle, LATITUDE_DELTA, LONGITUDE_DELTA } from '../../../components/map/mapStyle';
import { styles } from '../../../components/map/mapScreenStyles';
import ErrorState from '../../../components/common/ErrorState';
import MapWebFallback from '../../../components/map/MapWebFallback';
import MapFilters from '../../../components/map/MapFilters';
import MapNotice from '../../../components/map/MapNotice';
import PlaceCard from '../../../components/map/PlaceCard';
import PlaceMarker from '../../../components/map/PlaceMarker';
import RaiteRouteOverlay from '../../../components/map/RaiteRouteOverlay';
import PlaceDetailModal from '../../../components/map/PlaceDetailModal';
import AddPlaceModal from '../../../components/map/AddPlaceModal';
import FriendSelectionModal from '../../../components/map/FriendSelectionModal';
import RaiteConfirmModal from '../../../components/map/RaiteConfirmModal';
import RaiteAlertModal from '../../../components/map/RaiteAlertModal';

// Sin ubicación ni campus se muestra el país completo.
const MEXICO_REGION = { latitude: 23.8, longitude: -102.3, latitudeDelta: 24, longitudeDelta: 24 };

const regionAround = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({
  latitude,
  longitude,
  latitudeDelta: LATITUDE_DELTA,
  longitudeDelta: LONGITUDE_DELTA,
});

export default function MapScreen() {
  const router = useRouter();
  const mapRef = useRef<MapView>(null);

  const { location: userLocation, status: locationStatus, request: requestLocation } = useUserLocation();
  const data = useMapData(userLocation, locationStatus);
  const { currentUserId, friendIds } = data;
  const filters = useMapFilters();
  const place = usePlaceDetail();
  const add = useAddPlace(currentUserId, data.fetchLocationsAgain);
  const raite = useRaiteFlow(currentUserId, userLocation);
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
    if (userLocation && mapOpened.current) mapRef.current?.animateToRegion(regionAround(userLocation));
  }, [userLocation]);

  // «Pedir raite» desde Raites necesita la ubicación. Mientras el mapa apenas la está pidiendo, no se pide dos veces.
  useEffect(() => {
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
      <SafeAreaView style={styles.loadingContainer}>
        <ErrorState message={data.error} onRetry={data.reload} />
      </SafeAreaView>
    );
  }

  if (!data.ready) {
    return (
      <SafeAreaView style={styles.loadingContainer} testID="map-loading">
        <ActivityIndicator size="large" color="#bb86fc" />
        <Text style={styles.loadingText}>Cargando mapa...</Text>
      </SafeAreaView>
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
    <SafeAreaView style={styles.container}>
      {/* Mapa */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          initialRegion={start ? regionAround(start) : MEXICO_REGION}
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
          {/* Marker de usuario */}
          {userLocation && <Marker coordinate={userLocation} title="Tú" />}

          {/* Markers de ubicaciones */}
          {places.map((loc) => (
            <PlaceMarker
              key={loc.id}
              place={loc}
              pinColor={getPinColor(loc.createdBy, currentUserId, friendIds)}
              onPress={() => place.selectPlace(loc)}
            />
          ))}

          {/* Marker de raite */}
          {raite.isRaiteActive && raite.selectedRaitePlace && (
            <Marker coordinate={raite.selectedRaitePlace} pinColor="orange" title="Lugar para Raite" />
          )}

          {raite.selectedFriendRaite && userLocation && (
            <RaiteRouteOverlay from={userLocation} to={raite.selectedFriendRaite.to} />
          )}
        </MapView>

        <View style={overlay.top} pointerEvents="box-none">
          <MapFilters {...filters} />
          {!userLocation && !data.campusFailed && (
            <MapNotice
              testID="map-location-notice"
              message={locationMessage}
              action={{ label: 'Activar', onPress: requestLocation }}
            />
          )}
          {add.isAddingPlace && (
            <MapNotice testID="map-add-hint" message="Mantén presionado el mapa en el punto donde está el lugar." />
          )}
          {data.campusFailed && !data.error && (
            <MapNotice message="No pudimos cargar tu campus." action={{ label: 'Reintentar', onPress: data.reload }} />
          )}
          {data.error && <MapNotice message={data.error} action={{ label: 'Reintentar', onPress: data.reload }} />}
          {raitesEnabled() && raite.isRaiteActive && !raite.selectedRaitePlace && (
            <MapNotice testID="map-raite-hint" message="Toca en el mapa a dónde vas." />
          )}
          {raite.friendRaiteRequests.length > 0 && !(raitesEnabled() && raite.isRaiteActive) && (
            <TouchableOpacity accessibilityRole="button" style={[styles.pillBadge, overlay.pill]} onPress={raite.openFirstRequest}>
              <Ionicons name="car-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.pillBadgeText}>1 Solicitud de raite</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={overlay.bottom} pointerEvents="box-none">
          {selectedPlace ? (
            <PlaceCard
              place={selectedPlace}
              isOwn={selectedPlace.createdBy === currentUserId}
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

        {/* Loading si está cargando */}
        {data.isLoading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#bb86fc" />
            <Text style={styles.loadingText}>Buscando lugares...</Text>
          </View>
        )}
      </View>

      {/* Botón para "Agregar Lugar" */}
      <TouchableOpacity accessibilityRole="button"
        testID="map-add-place"
        style={[
          styles.addButton,
          add.isAddingPlace && { backgroundColor: '#333', borderWidth: 2, borderColor: '#bb86fc' },
        ]}
        onPress={add.toggleAddingPlace}
      >
        <Text style={[styles.addButtonText, add.isAddingPlace && { color: '#bb86fc' }]}>
          {add.isAddingPlace ? 'Cancelar' : 'Agregar lugar'}
        </Text>
      </TouchableOpacity>

      {/* Botón Pedir Raite. Con Raites encendido se pide desde ahí y aquí solo se cancela. */}
      {(!raitesEnabled() || raite.isRaiteActive) && (
      <TouchableOpacity accessibilityRole="button"
        style={[
          styles.raiteButton,
          raite.isRaiteActive && { backgroundColor: '#333', borderWidth: 2, borderColor: '#FF4081' },
        ]}
        onPress={onRaitePress}
      >
        <Text style={[styles.raiteButtonText, raite.isRaiteActive && { color: '#FF4081' }]}>
          {raite.isRaiteActive ? 'Cancelar raite' : 'Pedir raite'}
        </Text>
      </TouchableOpacity>
      )}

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

      <FriendSelectionModal
        visible={raite.friendSelectionModalVisible}
        friends={data.friends}
        selectedFriends={raite.selectedFriends}
        onToggle={raite.toggleFriendSelection}
        onCancel={() => raite.setFriendSelectionModalVisible(false)}
        onSend={raite.sendRaiteRequest}
      />

      <RaiteConfirmModal
        visible={raite.raiteConfirmModalVisible}
        hasPlace={!!raite.selectedRaitePlace}
        onCancel={raite.cancelRaiteRequest}
        onConfirm={raite.confirmRaiteRequest}
      />

      <RaiteAlertModal
        visible={raite.raiteAlertModalVisible}
        friendName={raite.selectedFriendRaite ? raite.selectedFriendRaite.friendName : null}
        onReject={raite.rejectRaiteAlert}
        onAccept={raite.handleAcceptRaite}
        onViewRoute={() => raite.setRaiteAlertModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const overlay = StyleSheet.create({
  top: { position: 'absolute', top: 12, left: 0, right: 0, gap: 10 },
  // Encima de los botones de agregar lugar y pedir raite.
  bottom: { position: 'absolute', bottom: 96, left: 0, right: 0 },
  // En la columna de avisos en lugar de flotar sobre los filtros.
  pill: { position: 'relative', top: 0, right: 0, alignSelf: 'flex-end', marginRight: 16 },
});
