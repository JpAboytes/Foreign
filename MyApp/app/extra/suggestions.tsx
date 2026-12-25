import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import SuggestionRow from '../../components/suggestions/SuggestionRow';
import AppText from '../../components/ui/AppText';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { useSuggestions } from '../../hooks/useSuggestions';
import { colors, spacing } from '../../theme';

// Tope de suggest_people.
const LIMIT = 50;

export default function SuggestionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { suggestions, requests, loading, error, profileIncomplete, refresh, reload, add } = useSuggestions(LIMIT);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const renderEmpty = () => {
    if (error) return <ErrorState message={error} onRetry={reload} />;
    return (
      <EmptyState
        testID="suggestions-empty"
        icon="people-outline"
        message={
          profileIncomplete
            ? 'Agrega tu campus, tu estado y lo que te gusta para ver gente como tú.'
            : 'Cuando se una alguien de tu campus, de tu estado o con tus gustos, lo verás aquí.'
        }
        action={
          profileIncomplete
            ? { label: 'Completar mi perfil', onPress: () => router.push('/extra/completeProfile') }
            : undefined
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        {loading ? (
          <CardListSkeleton testID="suggestions-loading" label="Cargando sugerencias" height={72} />
        ) : (
          <FlatList
            testID="suggestions-list"
            data={suggestions}
            keyExtractor={(item) => item.id}
            extraData={requests}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
            ListHeaderComponent={
              suggestions.length > 0 ? (
                <AppText variant="detail" color={colors.textMuted}>
                  Ordenados por lo que tienen en común contigo.
                </AppText>
              ) : undefined
            }
            ListEmptyComponent={renderEmpty()}
            renderItem={({ item }) => (
              <SuggestionRow
                allReasons
                suggestion={item}
                status={requests[item.id]}
                onPress={() => router.push(`/extra/friendProfile?uid=${item.id}`)}
                onAdd={() => add(item.id)}
              />
            )}
          />
        )}
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.md, padding: spacing.lg },
});
