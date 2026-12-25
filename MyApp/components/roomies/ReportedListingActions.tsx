import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useRouter } from 'expo-router';
import { deleteListing, setListingHidden } from '../../services/housingService';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

type Props = {
  listingId: string;
  hidden: boolean;
  /** Cambió el anuncio: hay que volver a leer la cola. */
  onChanged: () => void;
  /** Se borró el anuncio: el reporte queda revisado. */
  onDeleted: () => Promise<void> | void;
};

/** Lo que un admin puede hacer con un anuncio reportado. */
export default function ReportedListingActions({ listingId, hidden, onChanged, onDeleted }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, after: () => Promise<void> | void) => {
    setBusy(true);
    try {
      await action();
      await after();
    } catch (e) {
      logError('Error moderando el anuncio', e);
      Alert.alert('Error', 'No se pudo actualizar el anuncio. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert('¿Borrar este anuncio?', 'También se borran sus fotos. No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => run(() => deleteListing(listingId), onDeleted) },
    ]);

  return (
    <View style={styles.container}>
      <AppText variant="caption" color={hidden ? colors.pink : colors.textMuted}>
        {hidden
          ? 'Está oculto. Restáuralo para que vuelva a verse y se descarten sus reportes, o bórralo.'
          : 'Está visible para los demás.'}
      </AppText>
      <View style={styles.actions}>
        <Button
          title="Ver anuncio"
          variant="secondary"
          disabled={busy}
          onPress={() => router.push({ pathname: '/extra/roomieDetail', params: { listingId } })}
        />
        <Button
          title={hidden ? 'Restaurar' : 'Ocultar'}
          variant="secondary"
          disabled={busy}
          onPress={() => run(() => setListingHidden(listingId, !hidden), onChanged)}
          testID={`report-listing-${hidden ? 'restore' : 'hide'}`}
        />
        <Button
          title="Borrar"
          variant="secondary"
          icon="trash-outline"
          disabled={busy}
          onPress={confirmDelete}
          testID="report-listing-delete"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm, marginTop: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
