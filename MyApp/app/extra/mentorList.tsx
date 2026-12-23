import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useUser } from '../../context/UserContext';
import { useMentors } from '../../hooks/useMentors';
import MentorCard from '../../components/mentor/MentorCard';
import { Mentor } from '../../services/mentorService';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import MentorDetailModal from '../../components/mentor/MentorDetailModal';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import FilterPill from '../../components/ui/FilterPill';
import SearchField from '../../components/ui/SearchField';
import { colors, spacing } from '../../theme';

export default function MentorListScreen() {
  const router = useRouter();
  const { user, userProfile } = useUser();
  const userUniversity = userProfile?.university;
  
  const { 
    mentors, 
    loading, 
    refreshing, 
    error,
    reload,
    filter, 
    updateFilter, 
    refreshMentors 
  } = useMentors(userUniversity);
  
  const [selectedMentor, setSelectedMentor] = useState<Mentor | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  
  const handleSelectMentor = (mentor: Mentor) => {
    setSelectedMentor(mentor);
    setModalVisible(true);
  };
  
  const handleStartChat = (mentorId: string) => {
    setModalVisible(false);
    router.push({
      pathname: '/extra/chat',
      params: { friendId: mentorId, friendName: selectedMentor?.name }
    });
  };
  
  if (loading && !refreshing) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="mentorList-loading" label="Cargando mentores" height={168} />
      </View>
    );
  }

  if (error && mentors.length === 0) {
    return (
      <View style={styles.container} testID="mentorList-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.filters}>
        <SearchField
          label="Buscar mentores"
          placeholder="Nombre, universidad o tema"
          value={filter.searchTerm}
          onChangeText={(text) => updateFilter({ searchTerm: text })}
        />
        <View style={styles.pills}>
          <FilterPill
            label="Todos"
            selected={filter.university === null}
            onPress={() => updateFilter({ university: null })}
          />
          <FilterPill
            label="Mi universidad"
            selected={filter.university === userUniversity}
            onPress={() => updateFilter({ university: userUniversity })}
          />
        </View>
      </View>

      <FlatList
        data={mentors}
        keyExtractor={(item) => item.uid}
        renderItem={({ item }) => <MentorCard mentor={item} onPress={handleSelectMentor} />}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshMentors} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          <EmptyState
            testID="mentorList-empty"
            icon="people-outline"
            message="No hay mentores disponibles por ahora."
          />
        }
      />

      <MentorDetailModal
        isVisible={modalVisible}
        mentor={selectedMentor}
        onClose={() => setModalVisible(false)}
        // La BD no permite un chat con uno mismo (mentor_id = student_id)
        onStartChat={selectedMentor?.uid === user?.id ? undefined : handleStartChat}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  filters: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
});
