import React, { useState, useEffect, useMemo } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { useDirectConversations } from '../../hooks/useDirectConversations';
import { usePlanChats } from '../../hooks/usePlanChats';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ConversationRow from '../../components/chat/ConversationRow';
import { PLAN_SCENES } from '../../components/plans/planScenes';
import AppText from '../../components/ui/AppText';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import Photo from '../../components/ui/Photo';
import SearchField from '../../components/ui/SearchField';
import TextLink from '../../components/ui/TextLink';
import { excludeBlocked } from '../../services/moderationService';
import type { PlanChatSummary } from '../../services/planChatService';
import { useBlockedIds } from '../../hooks/useBlockedIds';
import { colors, spacing } from '../../theme';
import { listTime } from '../../utils/chatTime';
import { plansEnabled } from '../../utils/features';

interface FriendInfo {
  id: string;
  name: string;
  photoURL?: string;
  lastMessage?: string;
  timestamp?: number;
  unreadCount?: number;
}

type Row = { kind: 'plan'; chat: PlanChatSummary } | { kind: 'person'; person: FriendInfo };

const planPreview = ({ last }: PlanChatSummary, userId: string | undefined): string =>
  last ? `${last.senderId === userId ? 'Tú' : last.senderName}: ${last.text}` : 'Aún no hay mensajes';

export default function MessagesScreen() {
  const router = useRouter();
  const [filteredFriends, setFilteredFriends] = useState<FriendInfo[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [{ user: currentUser, isLoading: authLoading }] = useAuth();
  const { blockedIds } = useBlockedIds(currentUser?.id);

  // Conversaciones (amigos y chats con mensajes) en tiempo real (el servicio cierra el canal en el cleanup)
  const { conversations, loading, error, reload } = useDirectConversations(currentUser?.id, authLoading);
  // Las cuentas anónimas no usan Planes.
  const plans = usePlanChats(currentUser?.is_anonymous ? null : currentUser?.id, plansEnabled());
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

  const sections = useMemo((): { title: string; data: Row[] }[] => {
    const query = searchQuery.toLowerCase();
    const chats = plans.chats.filter((chat) =>
      `${chat.title}\n${planPreview(chat, currentUser?.id)}`.toLowerCase().includes(query)
    );
    return [
      { title: 'Tus planes', data: chats.map((chat): Row => ({ kind: 'plan', chat })) },
      { title: 'Personas', data: filteredFriends.map((person): Row => ({ kind: 'person', person })) },
    ].filter((section) => section.data.length > 0);
  }, [plans.chats, filteredFriends, searchQuery, currentUser?.id]);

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

  if (loading || plans.loading) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="messages-loading" label="Cargando conversaciones" height={80} count={6} />
      </View>
    );
  }

  if (error && friends.length === 0 && plans.chats.length === 0) {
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
        <SectionList
          sections={sections}
          keyExtractor={(item) => (item.kind === 'plan' ? `plan-${item.chat.planId}` : item.person.id)}
          stickySectionHeadersEnabled={false}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={
            <>
              {plans.failed && plans.chats.length === 0 && (
                <LoadFailure
                  text="No pudimos cargar los chats de tus planes."
                  onRetry={plans.retry}
                  testID="messages-plans-error"
                />
              )}
              {!!error && friends.length === 0 && (
                <LoadFailure text={error} onRetry={reload} testID="messages-people-error" />
              )}
            </>
          }
          // Los títulos solo hacen falta cuando hay chats de planes que separar.
          renderSectionHeader={({ section }) =>
            sections[0]?.title === 'Tus planes' ? (
              <AppText variant="headline" accessibilityRole="header" style={styles.sectionTitle}>
                {section.title}
              </AppText>
            ) : null
          }
          renderItem={({ item }) =>
            item.kind === 'plan' ? (
              <ConversationRow
                testID={`messages-plan-${item.chat.planId}`}
                name={item.chat.title}
                picture={<Photo source={PLAN_SCENES[item.chat.category]} rounded="photo" style={styles.scene} />}
                message={planPreview(item.chat, currentUser?.id)}
                time={item.chat.last ? listTime(item.chat.last.timestamp) : undefined}
                unread={item.chat.unread}
                onPress={() => router.push({ pathname: '/extra/planChat', params: { planId: item.chat.planId } })}
              />
            ) : (
              <ConversationRow
                testID={`messages-item-${item.person.id}`}
                name={item.person.name || 'Sin nombre'}
                photo={item.person.photoURL}
                message={item.person.lastMessage || 'Inicia una conversación'}
                unread={item.person.unreadCount}
                onPress={() => goToChat(item.person)}
              />
            )
          }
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

function LoadFailure({ text, onRetry, testID }: { text: string; onRetry: () => void; testID: string }) {
  return (
    <View style={styles.failed} testID={testID}>
      <AppText variant="detail" color={colors.textMuted} style={styles.failedText}>
        {text}
      </AppText>
      <TextLink title="Reintentar" accessibilityLabel={`${text} Reintentar`} onPress={onRetry} />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  search: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  separator: { height: spacing.sm },
  sectionTitle: { paddingTop: spacing.lg, paddingBottom: spacing.sm },
  scene: { width: 48, height: 48 },
  failed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  failedText: { flexShrink: 1 },
});
