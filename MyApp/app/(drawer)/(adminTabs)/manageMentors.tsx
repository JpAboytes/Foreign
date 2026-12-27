import React, { useCallback, useRef } from 'react';
import {
  SafeAreaView, View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AdminMentor } from '../../../services/adminService';
import { useAdminMentors } from '../../../hooks/useAdminMentors';
import ErrorState from '../../../components/common/ErrorState';
import EmptyState from '../../../components/common/EmptyState';
import { useFocusEffect, useRouter } from 'expo-router';

type User = AdminMentor;

export default function GestionMentores() {
  const { mentors, loading, error, reload, refreshSilently } = useAdminMentors();
  const router = useRouter();

  // Al volver de agregar, la lista incluye al mentor nuevo.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refreshSilently();
    }, [refreshSilently])
  );

  const onAdd = () => {
    router.push({ pathname: './addMentor' });
  };

  const renderMentor = ({ item }: { item: User }) => (
    <View style={styles.card}>
      <Text style={styles.name}>{item.name}</Text>
      <Text style={styles.subtitle}>
        {item.areas?.join(', ') || 'Sin áreas asignadas'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {loading ? (
        <View style={styles.loader} testID="manageMentors-loading">
          <ActivityIndicator color="#b388ff" size="large" />
        </View>
      ) : error ? (
        <View style={styles.loader} testID="manageMentors-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      ) : (
        <FlatList
          data={mentors}
          keyExtractor={u => u.id}
          renderItem={renderMentor}
          ListEmptyComponent={
            <EmptyState message="No hay mentores aún." icon="school-outline" testID="manageMentors-empty" />
          }
        />
      )}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Agregar mentor" style={styles.fab} onPress={onAdd}>
        <Ionicons name="add" size={28} color="#000"/>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    padding: 16, margin: 8, borderRadius: 8,
    backgroundColor: '#1a1a1a',
  },
  name: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  subtitle: { color: '#ccc', marginTop: 4 },
  fab: {
    position: 'absolute', right: 20, bottom: 20,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#b388ff', justifyContent:'center', alignItems:'center'
  },
});