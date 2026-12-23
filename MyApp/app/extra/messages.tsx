import React, { useState, useEffect, useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { useDirectConversations } from '../../hooks/useDirectConversations';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ConversationRow from '../../components/chat/ConversationRow';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import SearchField from '../../components/ui/SearchField';
import { excludeBlocked } from '../../services/moderationService';
import { useBlockedIds } from '../../hooks/useBlockedIds';
import { colors, spacing } from '../../theme';

interface FriendInfo {
  id: string;
  name: string;
  photoURL?: string;
  lastMessage?: string;
  timestamp?: number;
  unreadCount?: number;
}

export default function MessagesScreen() {
  const router = useRouter();
  const [filteredFriends, setFilteredFriends] = useState<FriendInfo[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [{ user: currentUser, isLoading: authLoading }] = useAuth();
  const { blockedIds } = useBlockedIds(currentUser?.id);

  // Conversaciones (amigos y chats con mensajes) en tiempo real (el servicio cierra el canal en el cleanup)
  const { conversations, loading, error, reload } = useDirectConversations(currentUser?.id, authLoading);
  const friends = useMemo<FriendInfo[]>(
    () =>
      [...conversations].sort((a, b) => {
        if (a.timestamp && b.timestamp) return b.timestamp - a.timestamp;
        if (a.timestamp) return -1;
        if (b.timestamp) return 1;
        return a.name.localeCompare(b.name);
      }),
    [conversations]
  );

  // Filtrar conversaciones cuando cambia la búsqueda
  useEffect(() => {
    // Las conversaciones con usuarios bloqueados no se muestran
    const visible = excludeBlocked(friends, blockedIds, (f) => f.id);
    if (searchQuery) {
      const lowercasedQuery = searchQuery.toLowerCase();
      const filtered = visible.filter(friend =>
        friend.name.toLowerCase().includes(lowercasedQuery) ||
        friend.lastMessage?.toLowerCase().includes(lowercasedQuery)
      );
      setFilteredFriends(filtered);
    } else {
      setFilteredFriends(visible);
    }
  }, [searchQuery, friends, blockedIds]);

  const goToChat = (friend: FriendInfo) => {
    router.push({
      pathname: '/extra/chat',
      params: { 
        friendId: friend.id,
        friendName: friend.name || 'Amigo',
        friendPhotoURL: friend.photoURL || '',
      }
    });
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="messages-loading" label="Cargando conversaciones" height={80} count={6} />
      </View>
    );
  }

  if (error && friends.length === 0) {
    return (
      <View style={styles.container} testID="messages-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        <View style={styles.search}>
          <SearchField
            label="Buscar conversaciones"
            placeholder="Buscar conversaciones"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
        <FlatList
          data={filteredFriends}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ConversationRow
              testID={`messages-item-${item.id}`}
              name={item.name || 'Sin nombre'}
              photo={item.photoURL}
              message={item.lastMessage || 'Inicia una conversación'}
              unread={item.unreadCount}
              onPress={() => goToChat(item)}
            />
          )}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              testID="messages-empty"
              icon="people-outline"
              message={searchQuery ? 'No hay conversaciones con esa búsqueda.' : 'Aún no tienes conversaciones.'}
              action={
                searchQuery
                  ? undefined
                  : { label: 'Agregar amigos', onPress: () => router.push('/extra/friendRequest') }
              }
            />
          }
        />
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  search: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  list: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
});
