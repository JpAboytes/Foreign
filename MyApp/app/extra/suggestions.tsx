import React, { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import SuggestionRow from '../../components/suggestions/SuggestionRow';
import { SuggestionsEmpty, SuggestionsError } from '../../components/suggestions/SuggestionsNotice';
import { useSuggestions } from '../../hooks/useSuggestions';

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

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        {loading ? (
          <View style={styles.centered} testID="suggestions-loading">
            <ActivityIndicator size="large" color="#bb86fc" />
          </View>
        ) : (
          <FlatList
            testID="suggestions-list"
            data={suggestions}
            keyExtractor={(item) => item.id}
            extraData={requests}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#bb86fc" />}
            ListHeaderComponent={
              suggestions.length > 0 ? (
                <Text style={styles.intro}>Ordenados por lo que tienen en común contigo.</Text>
              ) : undefined
            }
            ListEmptyComponent={
              error ? (
                <SuggestionsError onRetry={reload} />
              ) : (
                <SuggestionsEmpty
                  profileIncomplete={profileIncomplete}
                  onCompleteProfile={() => router.push('/extra/completeProfile')}
                />
              )
            }
            renderItem={({ item }) => (
              <SuggestionRow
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
  screen: { flex: 1, backgroundColor: '#121212' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16 },
  intro: { color: '#bbb', fontSize: 14, marginBottom: 12 },
});
