import React, { useCallback } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { useUser } from '../../context/UserContext';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import type { BlockedUser } from '../../services/moderationService';
import { useBlockedUsers } from '../../hooks/useBlockedUsers';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import Person from '../../components/ui/Person';
import { colors, radius, spacing } from '../../theme';

export default function BlockedUsersScreen() {
  const { user } = useUser();
  const { blocked, loading, error, reload, refresh, unblock } = useBlockedUsers(user?.id);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const confirmUnblock = (item: BlockedUser) => {
    Alert.alert('Desbloquear usuario', `¿Quieres volver a ver el contenido de ${item.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desbloquear',
        onPress: async () => {
          try {
            await unblock(item.id);
          } catch {
            Alert.alert('Error', 'No se pudo desbloquear al usuario. Intenta de nuevo.');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="blockedUsers-loading" label="Cargando usuarios bloqueados" height={72} count={3} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container} testID="blockedUsers-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        <FlatList
          data={blocked}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState message="No has bloqueado a nadie." icon="person-remove-outline" testID="blockedUsers-empty" />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Person name={item.name} photo={item.photoUrl || undefined} style={styles.person} />
              <Button
                title="Desbloquear"
                accessibilityLabel={`Desbloquear a ${item.name}`}
                variant="secondary"
                onPress={() => confirmUnblock(item)}
              />
            </View>
          )}
        />
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  person: { flex: 1 },
});
