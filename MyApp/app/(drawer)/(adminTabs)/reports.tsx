import React, { useState } from 'react';
import {
  SafeAreaView, View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { Alert } from '../../../utils/alerts';
import { useUser } from '../../../context/UserContext';
import { deleteAdminItem } from '../../../services/adminService';
import { deleteComment } from '../../../services/commentService';
import { deleteForumAnswer, type AdminReport, type ReportTarget } from '../../../services/moderationService';
import { deletePlan, deletePlanMessage } from '../../../services/planService';
import { deleteRaite } from '../../../services/raiteTripService';
import { useReportsQueue } from '../../../hooks/useReportsQueue';
import ReportedListingActions from '../../../components/roomies/ReportedListingActions';
import ErrorState from '../../../components/common/ErrorState';
import EmptyState from '../../../components/common/EmptyState';
import Photo from '../../../components/ui/Photo';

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
  plan: 'Plan',
  plan_message: 'Mensaje de un plan',
};

/** Contenido que se borra desde aquí. Los anuncios de vivienda tienen sus propias acciones. */
const DELETABLE: Partial<
  Record<
    ReportTarget,
    { what: string; article: 'este' | 'esta'; gone: string; consequence: string; remove: (id: string) => Promise<void> }
  >
> = {
  post: {
    what: 'publicación',
    article: 'esta',
    gone: 'No pudimos mostrarla. Puede que ya no exista.',
    consequence: 'Se borra con su foto y sus comentarios. No se puede deshacer.',
    remove: (id) => deleteAdminItem('posts', id),
  },
  comment: {
    what: 'comentario',
    article: 'este',
    gone: 'No pudimos mostrarlo. Puede que ya no exista.',
    consequence: 'Desaparece de la publicación. No se puede deshacer.',
    remove: (id) => deleteComment('', id),
  },
  forum_question: {
    what: 'pregunta',
    article: 'esta',
    gone: 'No pudimos mostrarla. Puede que ya no exista.',
    consequence: 'Se borra con todas sus respuestas. No se puede deshacer.',
    remove: (id) => deleteAdminItem('forums', id),
  },
  forum_answer: {
    what: 'respuesta',
    article: 'esta',
    gone: 'No pudimos mostrarla. Puede que ya no exista.',
    consequence: 'Se borra con sus comentarios. No se puede deshacer.',
    remove: deleteForumAnswer,
  },
  map_location: {
    what: 'lugar',
    article: 'este',
    gone: 'No pudimos mostrarlo. Puede que ya no exista.',
    consequence: 'Desaparece del mapa con sus fotos y calificaciones. No se puede deshacer.',
    remove: (id) => deleteAdminItem('locations', id),
  },
  raite: {
    what: 'raite',
    article: 'este',
    gone: 'Raite no disponible',
    consequence: 'Avisaremos a los pasajeros aceptados. No se puede deshacer.',
    remove: deleteRaite,
  },
  plan: {
    what: 'plan',
    article: 'este',
    gone: 'Plan no disponible',
    consequence: 'Se borra con su chat. Si no ha pasado, avisaremos a quienes van. No se puede deshacer.',
    remove: deletePlan,
  },
  plan_message: {
    what: 'mensaje',
    article: 'este',
    gone: 'Mensaje no disponible',
    consequence: 'Desaparece del chat del plan. No se puede deshacer.',
    remove: deletePlanMessage,
  },
};

export default function ReportesModeracion() {
  const { user } = useUser();
  const { reports, loading, refreshing, error, reload, refresh, refreshSilently, resolve } = useReportsQueue();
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

  const onDelete = (report: AdminReport) => {
    const target = DELETABLE[report.targetType];
    if (!target) return;
    Alert.alert(`¿Borrar ${target.article} ${target.what}?`, target.consequence, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: `Borrar ${target.what}`,
        style: 'destructive',
        onPress: async () => {
          setBusyId(report.id);
          try {
            await target.remove(report.targetId);
            await onResolve(report, 'reviewed');
            // Puede haber más reportes de lo mismo: que ya no lo ofrezcan para borrar.
            void refreshSilently();
          } catch (e) {
            logError(`Error al borrar contenido reportado: ${report.targetType}`, e);
            Alert.alert('Error', `No se pudo borrar ${target.article} ${target.what}. Inténtalo de nuevo.`);
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const renderReport = ({ item }: { item: AdminReport }) => {
    const busy = busyId === item.id;
    const deletable = DELETABLE[item.targetType];
    return (
      <View style={styles.card}>
        <Text style={styles.type}>{TARGET_LABELS[item.targetType] ?? item.targetType}</Text>
        {!!item.targetSummary && <Text style={styles.summary}>“{item.targetSummary}”</Text>}
        {item.targetLoadFailed
          ? (
            <Text testID={`report-load-failed-${item.id}`} style={styles.failed}>
              {item.targetSummary ? 'No pudimos cargar su foto.' : 'No pudimos cargar lo que se reportó.'} Desliza hacia
              abajo para actualizar antes de decidir.
            </Text>
          )
          : !item.targetSummary && <Text style={styles.muted}>{deletable?.gone ?? `ID: ${item.targetId}`}</Text>}
        {item.targetPhotos?.map(({ path, url }) => (
          <Photo key={path} source={{ uri: url, cacheKey: path }} alt="Foto reportada" style={styles.photo} />
        ))}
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
        {deletable && item.targetSummary && (
          <TouchableOpacity accessibilityRole="button"
            testID={`report-delete-${item.targetType}-${item.id}`}
            style={[styles.button, styles.delete, busy && styles.disabled]}
            disabled={busy}
            onPress={() => onDelete(item)}
          >
            <Text style={styles.deleteText}>Borrar {deletable.what}</Text>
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
  photo: { height: 200, marginBottom: 6 },
  reason: { color: '#ccc', marginBottom: 4 },
  failed: { color: '#ffb74d', marginBottom: 6 },
  muted: { color: '#888', fontSize: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  button: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6, marginLeft: 8 },
  dismiss: { backgroundColor: '#333' },
  dismissText: { color: '#fff' },
  review: { backgroundColor: '#b388ff' },
  reviewText: { color: '#000', fontWeight: 'bold' },
  delete: { marginTop: 12, marginLeft: 0, alignItems: 'center', borderWidth: 1, borderColor: '#ff8a80' },
  deleteText: { color: '#ff8a80', fontWeight: 'bold' },
  disabled: { opacity: 0.5 },
});
