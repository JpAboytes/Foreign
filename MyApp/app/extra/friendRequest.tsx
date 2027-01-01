import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { useFriendSearch } from '../../hooks/useFriendSearch';
import {
  sendFriendRequest as sendRequest,
  acceptFriendRequest as acceptRequest,
  rejectFriendRequest as rejectRequest,
  FriendRequestGoneError,
} from '../../services/profileService';
import { logError } from '../../services/monitoring';
import FriendSearchRow from '../../components/friends/FriendSearchRow';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { colors, spacing } from '../../theme';

export default function FriendRequestScreen() {
  const { currentUserId, users, friends, pendingRequests, sentRequests, loading, error, fetchUsers, reload, setRelation } =
    useFriendSearch();
  const [refreshing, setRefreshing] = useState(false);
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  // Función para actualizar el estado de carga para un usuario específico
  const setLoadingFor = (userId: string, isLoading: boolean) => {
    setLoadingStates(prev => ({
      ...prev,
      [userId]: isLoading
    }));
  };

  const statusOf = (userId: string) => {
    if (friends.includes(userId)) return 'friend';
    if (pendingRequests.includes(userId)) return 'pending';
    return sentRequests.includes(userId) ? 'sent' : 'none';
  };

  // Refrescar
  const onRefresh = async () => {
    setRefreshing(true);
    const updated = await fetchUsers();
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
    if (!updated) Alert.alert('Error', 'No pudimos actualizar la lista. Intenta de nuevo.');
  };

  // Enviar solicitud de amistad
  const sendFriendRequest = async (targetUserId: string) => {
    if (!currentUserId) return;
    
    setLoadingFor(targetUserId, true);
    
    try {
      await sendRequest(currentUserId, targetUserId);
      setRelation(targetUserId, 'sent');
      
      Alert.alert('Solicitud enviada', 'Tu solicitud ha sido enviada con éxito.');
      
      await fetchUsers();
    } catch (error) {
      logError('Error enviando solicitud', error);
      if ((error as { code?: string })?.code === '23505') {
        // Puede que la otra persona te haya agregado mientras veías la lista: al recargar sale «Aceptar».
        Alert.alert('Solicitud pendiente', 'Ya hay una solicitud entre ustedes.');
        await fetchUsers();
      } else {
        Alert.alert('Error', 'No se pudo enviar la solicitud.');
      }
    } finally {
      setLoadingFor(targetUserId, false);
    }
  };

  // Aceptar solicitud
  const acceptFriendRequest = async (requestingUserId: string) => {
    if (!currentUserId) return;
    
    setLoadingFor(requestingUserId, true);
    
    try {
      await acceptRequest(currentUserId, requestingUserId);
      setRelation(requestingUserId, 'friend');
      
      Alert.alert('Solicitud aceptada', '¡Ahora son amigos!');
      await fetchUsers();
    } catch (error) {
      if (error instanceof FriendRequestGoneError) {
        setRelation(requestingUserId, 'none');
        Alert.alert('Solicitud no disponible', 'Ya no hay una solicitud de esta persona.');
        await fetchUsers();
        return;
      }
      logError('Error aceptando solicitud', error);
      Alert.alert('Error', 'No se pudo aceptar la solicitud.');
    } finally {
      setLoadingFor(requestingUserId, false);
    }
  };

  // Rechazar solicitud
  const rejectFriendRequest = async (requestingUserId: string) => {
    if (!currentUserId) return;
    
    setLoadingFor(requestingUserId, true);
    
    try {
      await rejectRequest(currentUserId, requestingUserId);
      setRelation(requestingUserId, 'none');
      
      Alert.alert('Solicitud rechazada');
      await fetchUsers();
    } catch (error) {
      logError('Error rechazando solicitud', error);
      Alert.alert('Error', 'No se pudo rechazar la solicitud.');
    } finally {
      setLoadingFor(requestingUserId, false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="friendRequest-loading" label="Cargando usuarios" height={80} count={6} />
      </View>
    );
  }

  if (error && users.length === 0) {
    return (
      <View style={styles.container} testID="friendRequest-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <FriendSearchRow
              name={item.name || 'Sin nombre'}
              photo={item.photo}
              status={statusOf(item.id)}
              busy={loadingStates[item.id] || false}
              onAdd={() => sendFriendRequest(item.id)}
              onAccept={() => acceptFriendRequest(item.id)}
              onReject={() => rejectFriendRequest(item.id)}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              testID="friendRequest-empty"
              icon="search-outline"
              message="No se encontraron usuarios. Intenta más tarde."
            />
          }
        />
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl },
});
