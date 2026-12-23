import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import SuggestionCard from './SuggestionCard';
import { SuggestionsEmpty, SuggestionsError } from './SuggestionsNotice';
import type { useSuggestions } from '../../hooks/useSuggestions';

const SCREEN_PADDING = 16;

type Props = Pick<
  ReturnType<typeof useSuggestions>,
  'suggestions' | 'requests' | 'loading' | 'error' | 'profileIncomplete' | 'reload' | 'add'
>;

/** «Foráneos como tú» en el feed. */
export default function SuggestionsCarousel({
  suggestions,
  requests,
  loading,
  error,
  profileIncomplete,
  reload,
  add,
}: Props) {
  const router = useRouter();

  return (
    <View style={styles.section} testID="suggestions-carousel">
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Foráneos como tú</Text>
        {suggestions.length > 0 && (
          <TouchableOpacity
            testID="suggestions-see-all"
            accessibilityRole="button"
            accessibilityLabel="Ver todos los foráneos como tú"
            style={styles.seeAll}
            onPress={() => router.push('/extra/suggestions')}
          >
            <Text style={styles.seeAllText}>Ver todos</Text>
          </TouchableOpacity>
        )}
      </View>

      {suggestions.length > 0 ? (
        <FlatList
          horizontal
          data={suggestions}
          keyExtractor={(item) => item.id}
          extraData={requests}
          showsHorizontalScrollIndicator={false}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <SuggestionCard
              suggestion={item}
              status={requests[item.id]}
              onPress={() => router.push(`/extra/friendProfile?uid=${item.id}`)}
              onAdd={() => add(item.id)}
            />
          )}
        />
      ) : loading ? (
        <ActivityIndicator color="#bb86fc" style={styles.loader} />
      ) : error ? (
        <SuggestionsError onRetry={reload} />
      ) : (
        <SuggestionsEmpty
          profileIncomplete={profileIncomplete}
          onCompleteProfile={() => router.push('/extra/completeProfile')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  seeAll: { minHeight: 44, justifyContent: 'center' },
  seeAllText: { color: '#bb86fc', fontSize: 15, fontWeight: '700' },
  // El feed ya trae margen: el carrusel llega hasta las orillas.
  list: { marginHorizontal: -SCREEN_PADDING, marginTop: 6 },
  listContent: { paddingHorizontal: SCREEN_PADDING, gap: 12 },
  loader: { marginVertical: 40 },
});
