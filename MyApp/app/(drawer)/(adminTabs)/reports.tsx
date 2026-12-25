import React, { useState } from 'react';
import {
  SafeAreaView, View, Text, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import { useUser } from '../../../context/UserContext';
import type { AdminReport, ReportTarget } from '../../../services/moderationService';
import { deleteRaite } from '../../../services/raiteTripService';
import { useReportsQueue } from '../../../hooks/useReportsQueue';
import ReportedListingActions from '../../../components/roomies/ReportedListingActions';
import ErrorState from '../../../components/common/ErrorState';
import EmptyState from '../../../components/common/EmptyState';

import { logError } from '../../../services/monitoring';
const TARGET_LABELS: Record<ReportTarget, string> = {
  post: 'Publicación',
  comment: 'Comentario',
  forum_question: 'Pregunta del foro',
  forum_answer: 'Respuesta del foro',
  message: 'Mensaje de chat',
  user: 'Usuario',
  map_location: 'Ubicación del mapa',
  raite: 'Raite',
  housing_listing: 'Anuncio de vivienda',
};

export default function ReportesModeracion() {
  const { user } = useUser();
  const { reports, loading, refreshing, error, reload, refresh, resolve } = useReportsQueue();
  const [busyId, setBusyId] = useState<string | null>(null);

  const onResolve = async (report: AdminReport, status: 'reviewed' | 'dismissed') => {
    if (!user) return;
    setBusyId(report.id);
    try {
      await resolve(report.id, user.id, status);
    } catch (e) {
      logError('Error al actualizar el reporte', e);
      Alert.alert('Error', 'No se pudo actualizar el reporte. Inténtalo de nuevo.');
    } finally {
      setBusyId(null);
    }
  };

  const onDeleteRaite = (report: AdminReport) => {
    Alert.alert('¿Borrar este raite?', 'Avisaremos a los pasajeros aceptados. No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar raite',
        style: 'destructive',
        onPress: async () => {
          setBusyId(report.id);
          try {
            await deleteRaite(report.targetId);
            await onResolve(report, 'reviewed');
          } catch (e) {
            logError('Error al borrar el raite reportado', e);
            Alert.alert('Error', 'No se pudo borrar el raite. Inténtalo de nuevo.');
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const renderReport = ({ item }: { item: AdminReport }) => {
    const busy = busyId === item.id;
    return (
      <View style={styles.card}>
        <Text style={styles.type}>{TARGET_LABELS[item.targetType] ?? item.targetType}</Text>
        {item.targetSummary
          ? <Text style={styles.summary}>“{item.targetSummary}”</Text>
          : <Text style={styles.muted}>{item.targetType === 'raite' ? 'Raite no disponible' : `ID: ${item.targetId}`}</Text>}
        <Text style={styles.reason}>Motivo: {item.reason}</Text>
        <Text style={styles.muted}>
          Reportado por {item.reporterName || 'usuario'} · {new Date(item.createdAt).toLocaleString('es-MX')}
        </Text>
        {item.listingHidden !== undefined && (
          <ReportedListingActions
            listingId={item.targetId}
            hidden={item.listingHidden}
            onChanged={refresh}
            onDeleted={async () => {
              await onResolve(item, 'reviewed');
              await refresh();
            }}
          />
        )}
        {/* El reporte de un anuncio oculto se cierra al restaurarlo o borrarlo; si no, quedaría oculto sin nadie que lo revise. */}
        {!item.listingHidden && (
          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.button, styles.dismiss, busy && styles.disabled]}
              disabled={busy}
              onPress={() => onResolve(item, 'dismissed')}
            >
              <Text style={styles.dismissText}>Descartar</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.button, styles.review, busy && styles.disabled]}
              disabled={busy}
              onPress={() => onResolve(item, 'reviewed')}
            >
              <Text style={styles.reviewText}>Revisado</Text>
            </TouchableOpacity>
          </View>
        )}
        {item.targetType === 'raite' && item.targetSummary && (
          <TouchableOpacity accessibilityRole="button"
            testID={`report-delete-raite-${item.id}`}
            style={[styles.button, styles.deleteRaite, busy && styles.disabled]}
            disabled={busy}
            onPress={() => onDeleteRaite(item)}
          >
            <Text style={styles.deleteRaiteText}>Borrar raite</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} testID="reports-loading">
        <ActivityIndicator style={styles.center} color="#b388ff" size="large" />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} testID="reports-error">
        <ErrorState message={error} onRetry={reload} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={reports}
        keyExtractor={(r) => r.id}
        renderItem={renderReport}
        refreshing={refreshing}
        onRefresh={refresh}
        contentContainerStyle={reports.length === 0 ? styles.centerGrow : undefined}
        ListEmptyComponent={<EmptyState message="No hay reportes pendientes." icon="shield-checkmark-outline" testID="reports-empty" />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerGrow: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  card: { padding: 16, margin: 8, borderRadius: 8, backgroundColor: '#1a1a1a' },
  type: { color: '#b388ff', fontSize: 14, fontWeight: 'bold', marginBottom: 4 },
  summary: { color: '#fff', fontSize: 16, marginBottom: 6 },
  reason: { color: '#ccc', marginBottom: 4 },
  muted: { color: '#888', fontSize: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  button: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6, marginLeft: 8 },
  dismiss: { backgroundColor: '#333' },
  dismissText: { color: '#fff' },
  review: { backgroundColor: '#b388ff' },
  reviewText: { color: '#000', fontWeight: 'bold' },
  deleteRaite: { marginTop: 12, marginLeft: 0, alignItems: 'center', borderWidth: 1, borderColor: '#ff8a80' },
  deleteRaiteText: { color: '#ff8a80', fontWeight: 'bold' },
  disabled: { opacity: 0.5 },
});
