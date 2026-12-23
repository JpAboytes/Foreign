import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useChats } from '../../hooks/useChats';
import { useAuth } from '../../hooks/useAuth';
import ChatSessionCard from '../../components/mentor/ChatSessionCard';
import { excludeBlocked } from '../../services/moderationService';
import { useBlockedIds } from '../../hooks/useBlockedIds';
import { ChatSession } from '../../services/mentorService';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { colors, spacing } from '../../theme';

export default function ReceivedChatsScreen() {
  const router = useRouter();
  const [{ user }] = useAuth();
  const userId = user?.id ?? '';
  const { blockedIds } = useBlockedIds(userId);
  
  const { 
    chatSessions, 
    loading, 
    error,
    reload
  } = useChats(userId, true);
  
  const handleSelectSession = (session: ChatSession) => {
    router.push({
      pathname: '/extra/chat',
      params: { friendId: session.studentId, friendName: session.student?.name }
    });
  };
  
  const visibleSessions = excludeBlocked(chatSessions, blockedIds, (s) => s.studentId);

  if (loading.sessions) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="receivedChats-loading" label="Cargando conversaciones" height={80} count={5} />
      </View>
    );
  }

  if (error && chatSessions.length === 0) {
    return (
      <View style={styles.container} testID="receivedChats-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={visibleSessions}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ChatSessionCard session={item} isMentor onPress={handleSelectSession} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            testID="receivedChats-empty"
            icon="chatbubbles-outline"
            message="Aún no tienes chats recibidos."
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
});
