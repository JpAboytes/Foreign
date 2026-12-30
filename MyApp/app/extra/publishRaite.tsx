import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { usePreventRemove, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import Notice from '../../components/ui/Notice';
import SafetySheet from '../../components/raites/SafetySheet';
import { whenRaitesEnabled } from '../../components/raites/whenRaitesEnabled';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import IconButton from '../../components/ui/IconButton';
import SelectField from '../../components/ui/SelectField';
import { useUser } from '../../context/UserContext';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { useRaiteSafety } from '../../hooks/useRaiteSafety';
import { logError } from '../../services/monitoring';
import { findPublishedRaite, publishRaite, RaiteError, type NewRaite } from '../../services/raiteTripService';
import { colors, spacing } from '../../theme';
import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  DEPARTURE_TIMES,
  departureDays,
  departureError,
  deviceTimeZone,
  formatDay,
  formatTime,
  fromZoned,
} from '../../utils/raiteDates';
import { raiteErrorMessage } from '../../utils/raiteMessages';
import { placeTimeZone } from '../../utils/raitePlaces';

const MAX_SEATS = 8;
const TIME_OPTIONS = DEPARTURE_TIMES.map((value) => ({ value, label: formatTime(value) }));

type Errors = { origin?: string; destination?: string; departure?: string; form?: string };

function PublishRaiteScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user } = useUser();
  const { guard, sheet } = useRaiteSafety(user?.id);

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [day, setDay] = useState(() => departureDays(deviceTimeZone())[1]);
  const [time, setTime] = useState('08:00');
  const [seats, setSeats] = useState(3);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const published = useRef(false);
  // Lo que se mandó sin saber si llegó: antes de mandarlo igual otra vez se busca, para no publicar el raite dos veces.
  const unconfirmed = useRef(new Set<string>());
  const [publishedId, setPublishedId] = useState<string | null>(null);

  const seatsText = seats === 1 ? '1 lugar' : `${seats} lugares`;
  useAnnouncement(seatsText);
  useAnnouncement(errors.departure);

  // La hora es la del lugar de salida; si no lo conocemos, la del teléfono.
  const originZone = placeTimeZone(origin);
  const timeZone = originZone ?? deviceTimeZone();
  const dayOptions = useMemo(
    () =>
      departureDays(timeZone).map((value, i) => ({
        value,
        label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : formatDay(value),
      })),
    [timeZone],
  );

  const [leaving, setLeaving] = useState(false);
  const dirty = !!(origin.trim() || destination.trim() || notes.trim());
  usePreventRemove(dirty && !publishedId && !leaving, ({ repeat }) => {
    const [title, message, stay] = saving
      ? ['Tu raite se está publicando', 'Si sales ahora, revisa en «Mis raites» si quedó publicado.', 'Esperar']
      : ['¿Salir sin publicar?', 'Se borrará lo que escribiste.', 'Seguir escribiendo'];
    Alert.alert(
      title,
      message,
      [
        { text: stay, style: 'cancel' },
        {
          text: 'Salir',
          style: 'destructive',
          onPress: () => {
            // Se publicó con el aviso abierto: ya se está mostrando el raite.
            if (published.current) return;
            setLeaving(true);
            repeat();
          },
        },
      ],
      { cancelable: true },
    );
  });

  // Hasta que el raite está publicado deja de pedirse confirmación para salir; por eso se navega aquí.
  useEffect(() => {
    if (publishedId) router.replace({ pathname: '/extra/raiteDetail', params: { raiteId: publishedId, published: '1' } });
  }, [publishedId, router]);

  const clearDeparture = () => setErrors((current) => ({ ...current, departure: undefined }));

  const publish = async (raite: NewRaite) => {
    const sent = JSON.stringify(raite);
    const saved = unconfirmed.current.has(sent) ? await findPublishedRaite(user?.id ?? '', raite) : null;
    if (saved) return saved;
    try {
      return await publishRaite(raite);
    } catch (error) {
      if (!(error instanceof RaiteError) && !(error instanceof ObjectionableContentError)) unconfirmed.current.add(sent);
      throw error;
    }
  };

  const send = async () => {
    submitting.current = true;
    setSaving(true);
    try {
      const id = await publish({
        origin: origin.trim(),
        destination: destination.trim(),
        departsAt: fromZoned(day, time, timeZone),
        departureTz: timeZone,
        seats,
        notes: notes.trim(),
      });
      published.current = true;
      setPublishedId(id);
    } catch (error) {
      const message = raiteErrorMessage(error);
      if (error instanceof RaiteError && error.status === 'invalid_departure') setErrors({ departure: message });
      else setErrors({ form: message });
      if (!(error instanceof RaiteError) && !(error instanceof ObjectionableContentError)) {
        logError('Error publicando el raite', error);
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const submit = async () => {
    const found: Errors = {
      origin: origin.trim() ? undefined : 'Escribe de dónde sales.',
      destination: destination.trim() ? undefined : 'Escribe a dónde vas.',
      departure: departureError(fromZoned(day, time, timeZone)) ?? undefined,
    };
    setErrors(found);
    if (Object.values(found).some(Boolean) || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    try {
      await guard(send);
    } catch (error) {
      logError('Error preparando la publicación del raite', error);
      setErrors({ form: raiteErrorMessage(error) });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'android' ? 'height' : undefined}>
      <MaxWidthContainer>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
        >
          <Field
            label="Sales de"
            placeholder="Ciudad o zona"
            value={origin}
            onChangeText={(value) => {
              setOrigin(value);
              setErrors((current) => ({ ...current, origin: undefined, departure: undefined }));
            }}
            error={errors.origin}
            maxLength={80}
            autoCapitalize="words"
            testID="publish-origin"
          />
          <Field
            label="Vas a"
            placeholder="Ciudad de destino"
            value={destination}
            onChangeText={(value) => {
              setDestination(value);
              setErrors((current) => ({ ...current, destination: undefined }));
            }}
            error={errors.destination}
            maxLength={80}
            autoCapitalize="words"
            testID="publish-destination"
          />
          <View style={styles.group}>
            <View style={styles.columns}>
              <View style={styles.column}>
                <SelectField
                  label="Día"
                  icon="calendar-outline"
                  value={day}
                  options={dayOptions}
                  onChange={(value) => {
                    setDay(value);
                    clearDeparture();
                  }}
                  testID="publish-day"
                />
              </View>
              <View style={styles.column}>
                <SelectField
                  label="Hora"
                  icon="time-outline"
                  value={time}
                  options={TIME_OPTIONS}
                  onChange={(value) => {
                    setTime(value);
                    clearDeparture();
                  }}
                  testID="publish-time"
                />
              </View>
            </View>
            <AppText
              variant="caption"
              color={errors.departure ? colors.pink : colors.textMuted}
              accessibilityLiveRegion={errors.departure ? 'polite' : 'none'}
              testID="publish-departure-help"
            >
              {errors.departure ??
                (!origin.trim()
                  ? 'Hora del lugar de donde sales'
                  : originZone
                    ? `Hora de ${origin.trim()}`
                    : 'Usamos la hora de tu teléfono. Si allá es otra, agrega el estado: «San Felipe, Baja California».')}
            </AppText>
          </View>
          <View style={styles.seats}>
            <AppText variant="label" style={styles.seatsLabel}>
              Lugares
            </AppText>
            <IconButton
              icon="remove"
              accessibilityLabel="Quitar un lugar"
              disabled={seats <= 1}
              onPress={() => setSeats((value) => value - 1)}
              style={styles.step}
              testID="publish-seats-less"
            />
            <AppText
              variant="title"
              accessibilityLabel={seatsText}
              accessibilityLiveRegion="polite"
              style={styles.count}
              testID="publish-seats"
            >
              {seats}
            </AppText>
            <IconButton
              icon="add"
              accessibilityLabel="Agregar un lugar"
              disabled={seats >= MAX_SEATS}
              onPress={() => setSeats((value) => value + 1)}
              style={styles.step}
              testID="publish-seats-more"
            />
          </View>
          <Field
            label="Notas (opcional)"
            placeholder="Salgo después de clases. Cabe una maleta mediana por persona."
            value={notes}
            onChangeText={setNotes}
            maxLength={500}
            multiline
            testID="publish-notes"
          />
          <Notice
            icon="shield-checkmark-outline"
            tone="good"
            announce={false}
            title="Escribe solo la ciudad o zona"
            text="No pongas tu dirección ni un precio. Un raite publicado no se edita: se cancela y se publica otro."
          />
          {!!errors.form && <Notice icon="alert-circle-outline" tone="bad" title={errors.form} testID="publish-error" />}
          <Button title="Publicar raite" size="large" loading={saving} onPress={submit} testID="publish-submit" />
        </ScrollView>
      </MaxWidthContainer>
      <SafetySheet {...sheet} />
    </KeyboardAvoidingView>
  );
}

export default whenRaitesEnabled(PublishRaiteScreen);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.xl },
  group: { gap: spacing.sm },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  column: { flexGrow: 1, flexBasis: 140 },
  seats: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  seatsLabel: { flex: 1 },
  step: { backgroundColor: colors.surfaceRaised },
  count: { minWidth: 32, textAlign: 'center' },
});
