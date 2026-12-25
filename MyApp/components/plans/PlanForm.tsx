import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { usePreventRemove } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { logError } from '../../services/monitoring';
import { PhotoUploadError } from '../../services/privatePhotoService';
import { PlanError, type Plan, type PlanCategory, type PlanInput, type PlanVisibility } from '../../services/planService';
import { colors, spacing } from '../../theme';
import type { Campus } from '../../services/campusService';
import { isOtherTimeZone, planDayLabel, planDays, suggestedStart, zonedParts } from '../../utils/planDates';
import { PLAN_CATEGORIES } from '../../utils/planDetails';
import { placeTimeZone } from '../../utils/raitePlaces';
import { isExpectedPlanError, planErrorMessage } from '../../utils/planMessages';
import { DEPARTURE_TIMES, deviceTimeZone, formatTime, fromZoned } from '../../utils/raiteDates';
import MaxWidthContainer from '../MaxWidthContainer';
import Notice from '../raites/Notice';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import ChoiceGroup from '../ui/ChoiceGroup';
import Field from '../ui/Field';
import IconButton from '../ui/IconButton';
import SelectField from '../ui/SelectField';
import PlanPhotoField, { type PlanFormPhoto } from './PlanPhotoField';

const MIN_CAPACITY = 2;
const MAX_CAPACITY = 30;
const VISIBILITIES = [
  { value: 'campus', label: 'Mi campus' },
  { value: 'friends', label: 'Solo mis amigos' },
] as const;

type Errors = Partial<Record<'title' | 'category' | 'place' | 'start' | 'capacity' | 'visibility' | 'photo' | 'form', string>>;

/** En qué campo se muestra cada rechazo del servidor; los demás van junto al botón. */
const ERROR_FIELDS: Partial<Record<PlanError['status'], keyof Errors>> = {
  invalid_title: 'title',
  invalid_place: 'place',
  past_time: 'start',
  too_far: 'start',
  capacity_too_low: 'capacity',
  campus_required: 'visibility',
  invalid_photo: 'photo',
};

type Props = {
  /** Plan que se edita; sin él se arma uno nuevo. */
  plan?: Plan;
  hasCampus: boolean;
  /** Campus de quien arma el plan: de ahí sale la hora de los planes del campus. */
  campus?: Pick<Campus, 'city' | 'state'>;
  /** Guarda en el servidor y devuelve el id del plan. */
  onSave: (plan: PlanInput) => Promise<string>;
  /** Ya se guardó y se puede dejar la pantalla. */
  onSaved: (planId: string) => void;
  /** Lo que va antes de guardar, como los consejos de seguridad. Puede dejar la acción para después. */
  guard?: (action: () => Promise<void>) => Promise<void>;
};

const saveNow = (action: () => Promise<void>) => action();

export default function PlanForm({ plan, hasCampus, campus, onSave, onSaved, guard = saveNow }: Props) {
  const { bottom } = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [initial] = useState(() => ({
    title: plan?.title ?? '',
    category: (plan?.category ?? null) as PlanCategory | null,
    place: plan?.place ?? '',
    capacity: plan?.capacity ?? 8,
    visibility: (plan?.visibility ?? null) as PlanVisibility | null,
    details: plan?.details ?? '',
    photo: (plan?.photo ?? null) as PlanFormPhoto | null,
  }));
  const [values, setValues] = useState(initial);
  // Vacío mientras no se toque: la hora sugerida depende de la zona.
  const [picked, setPicked] = useState<{ day: string; time: string } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const submitting = useRef(false);
  const capacityText = `${values.capacity} personas`;
  useAnnouncement(capacityText);
  const saved = useRef(false);

  // Sin elegir, el plan es para el campus si la persona ya tiene uno. Uno que ya es del campus se puede quedar así.
  const canOpenToCampus = hasCampus || plan?.visibility === 'campus';
  const defaultVisibility = initial.visibility ?? (canOpenToCampus ? 'campus' : 'friends');
  const visibility = values.visibility ?? defaultVisibility;

  // Un plan del campus va con la hora de allá, aunque quien lo arma ande en otra zona; uno para amigos puede ser donde
  // sea y va con la del teléfono. Al editar se conserva la que ya tenía.
  const campusZone = campus ? placeTimeZone(`${campus.city}, ${campus.state}`) : null;
  const timeZone = plan?.startsTz ?? (visibility === 'campus' && campusZone ? campusZone : deviceTimeZone());
  const start = useMemo(
    () => (plan ? zonedParts(plan.startsAt, timeZone) : suggestedStart(timeZone)),
    [plan, timeZone],
  );
  const { day, time } = picked ?? start;
  const chosenStart = fromZoned(day, time, timeZone).toISOString();
  const zoneNote = isOtherTimeZone(chosenStart, timeZone)
    ? `Es la hora ${plan ? 'del lugar del plan' : `de ${campus?.city}`}, no la de tu teléfono.`
    : !plan && hasCampus && (!campusZone || isOtherTimeZone(chosenStart, campusZone))
      ? 'Es la hora de tu teléfono.'
      : undefined;

  const change = <K extends keyof typeof initial>(key: K, value: (typeof initial)[K], error?: keyof Errors) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (error) setErrors((current) => ({ ...current, [error]: undefined, form: undefined }));
  };

  // Al tocar uno se fijan los dos: el otro no debe cambiar solo si después cambia la zona.
  const changeStart = (next: { day: string } | { time: string }) => {
    setPicked({ day, time, ...next });
    setErrors((current) => ({ ...current, start: undefined, form: undefined }));
  };

  const dayOptions = useMemo(
    () =>
      // El día elegido puede quedar fuera al pasar a una zona donde todavía es ayer.
      [...new Set([...planDays(timeZone), day])]
        .sort()
        .map((value) => ({ value, label: planDayLabel(value, timeZone) })),
    [timeZone, day],
  );
  const timeOptions = useMemo(
    () =>
      [...new Set([...DEPARTURE_TIMES, start.time])].sort().map((value) => ({ value, label: formatTime(value) })),
    [start.time],
  );

  const sameStart = day === start.day && time === start.time;
  const dirty =
    !sameStart ||
    visibility !== defaultVisibility ||
    (Object.keys(initial) as (keyof typeof initial)[]).some(
      (key) => key !== 'visibility' && values[key] !== initial[key],
    );
  usePreventRemove(dirty && !savedId && !leaving, ({ repeat }) => {
    const [title, message, stay] = saving
      ? ['Tu plan se está guardando', 'Si sales ahora, revisa en «Mis planes» si quedó guardado.', 'Esperar']
      : plan
        ? ['¿Salir sin guardar?', 'Se perderán tus cambios.', 'Seguir editando']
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
            // Se guardó con el aviso abierto: ya se está saliendo de la pantalla.
            if (saved.current) return;
            setLeaving(true);
            repeat();
          },
        },
      ],
      // Atrás de Android cierra el aviso.
      { cancelable: true },
    );
  });

  // Hasta que el plan está guardado deja de pedirse confirmación para salir; por eso se navega aquí.
  useEffect(() => {
    if (savedId) onSaved(savedId);
    // Solo al guardar: `onSaved` cambia en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedId]);

  const showError = (error: unknown) => {
    if (error instanceof PhotoUploadError) {
      setErrors({ form: 'No se subió la foto. Inténtalo otra vez o quítala.' });
      return;
    }
    if (!isExpectedPlanError(error)) logError('Error guardando el plan', error);
    const field = error instanceof PlanError ? ERROR_FIELDS[error.status] : undefined;
    setErrors({ [field ?? 'form']: planErrorMessage(error) });
  };

  const send = async (input: PlanInput) => {
    submitting.current = true;
    setSaving(true);
    try {
      const id = await onSave(input);
      saved.current = true;
      setSavedId(id);
    } catch (error) {
      showError(error);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const submit = async () => {
    if (submitting.current) return;
    const title = values.title.trim();
    const place = values.place.trim();
    const { category } = values;
    // Un plan que se edita sin tocar la hora conserva sus segundos: así no se avisa de un cambio que no hubo.
    const sameTime = !!plan && sameStart;
    const startsAt = sameTime ? new Date(plan.startsAt) : fromZoned(day, time, timeZone);
    const found: Errors = {
      title: title ? undefined : 'Escribe qué se arma.',
      category: category ? undefined : 'Elige una categoría.',
      place: place ? undefined : 'Escribe dónde se van a ver.',
      start: startsAt.getTime() > Date.now() ? undefined : 'Esa hora ya pasó. Elige una más tarde.',
      capacity:
        plan && values.capacity < plan.attendeeCount
          ? `Ya van ${plan.attendeeCount}. El cupo no puede ser menor.`
          : undefined,
    };
    const missing = Object.values(found).filter(Boolean).length;
    setErrors({ ...found, form: missing ? missingText(found) : undefined });
    if (missing || !category) return;

    const input: PlanInput = {
      title,
      category,
      place,
      startsAt,
      startsTz: timeZone,
      capacity: values.capacity,
      visibility,
      details: values.details.trim(),
      photo: values.photo && ('path' in values.photo ? { path: values.photo.path } : { uri: values.photo.uri }),
    };
    submitting.current = true;
    setSaving(true);
    try {
      await guard(() => send(input));
    } catch (error) {
      showError(error);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'android' ? 'height' : undefined}
      // El encabezado queda fuera: sin contarlo, el teclado tapa «Detalles» y el botón.
      keyboardVerticalOffset={headerHeight}
    >
      <MaxWidthContainer>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
        >
          <Field
            label="¿Qué se arma?"
            placeholder="Ej. ¿Quién jala por tacos?"
            value={values.title}
            onChangeText={(value) => change('title', value, 'title')}
            error={errors.title}
            maxLength={80}
            testID="plan-form-title"
          />
          <View style={styles.group}>
            <PlanPhotoField photo={values.photo} onChange={(value) => change('photo', value, 'photo')} />
            <Problem text={errors.photo} />
          </View>
          <View style={styles.group}>
            <ChoiceGroup
              label="Categoría"
              options={PLAN_CATEGORIES}
              isSelected={(value) => value === values.category}
              onPress={(value) => change('category', value, 'category')}
              testID="plan-form-category"
            />
            <Problem text={errors.category} />
          </View>
          <Field
            label="Lugar"
            placeholder="Nombre del lugar o zona"
            value={values.place}
            onChangeText={(value) => change('place', value, 'place')}
            error={errors.place}
            maxLength={120}
            testID="plan-form-place"
          />
          <View style={styles.group}>
            <View style={styles.columns}>
              <View style={styles.column}>
                <SelectField
                  label="Día"
                  icon="calendar-outline"
                  value={day}
                  options={dayOptions}
                  onChange={(value) => changeStart({ day: value })}
                  testID="plan-form-day"
                />
              </View>
              <View style={styles.column}>
                <SelectField
                  label="Hora"
                  icon="time-outline"
                  value={time}
                  options={timeOptions}
                  onChange={(value) => changeStart({ time: value })}
                  testID="plan-form-time"
                />
              </View>
            </View>
            {!!zoneNote && (
              <AppText variant="caption" color={colors.textMuted} testID="plan-form-zone">
                {zoneNote}
              </AppText>
            )}
            <Problem text={errors.start} testID="plan-form-start-error" />
          </View>
          <View style={styles.group}>
            <View style={styles.capacity}>
              <View style={styles.capacityLabel}>
                <AppText variant="label">Cupo</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Contándote a ti
                </AppText>
              </View>
              <IconButton
                icon="remove"
                accessibilityLabel="Quitar un lugar"
                disabled={values.capacity <= MIN_CAPACITY}
                onPress={() => change('capacity', values.capacity - 1, 'capacity')}
                style={styles.step}
                testID="plan-form-less"
              />
              <AppText
                variant="title"
                accessibilityLabel={capacityText}
                accessibilityLiveRegion="polite"
                style={styles.count}
                testID="plan-form-capacity"
              >
                {values.capacity}
              </AppText>
              <IconButton
                icon="add"
                accessibilityLabel="Agregar un lugar"
                disabled={values.capacity >= MAX_CAPACITY}
                onPress={() => change('capacity', values.capacity + 1, 'capacity')}
                style={styles.step}
                testID="plan-form-more"
              />
            </View>
            <Problem text={errors.capacity} />
          </View>
          <View style={styles.group}>
            <ChoiceGroup
              label="¿Quién lo ve?"
              options={canOpenToCampus ? VISIBILITIES : VISIBILITIES.slice(1)}
              isSelected={(value) => value === visibility}
              onPress={(value) => change('visibility', value, 'visibility')}
              testID="plan-form-visibility"
            />
            {errors.visibility ? (
              <Problem text={errors.visibility} />
            ) : (
              <AppText variant="caption" color={colors.textMuted}>
                {!canOpenToCampus
                  ? 'Para abrirlo a tu campus, primero elígelo en tu perfil.'
                  : visibility === 'campus'
                    ? 'Lo verán estudiantes de tu campus.'
                    : 'Solo lo verán tus amigos en Foreign.'}
              </AppText>
            )}
          </View>
          <Field
            label="Detalles (opcional)"
            placeholder="Ej. Cada quien paga lo suyo"
            value={values.details}
            onChangeText={(value) => change('details', value)}
            maxLength={500}
            multiline
            testID="plan-form-details"
          />
          <Notice
            icon="shield-checkmark-outline"
            tone="good"
            announce={false}
            title="Queda en un lugar público"
            text="No pongas tu dirección ni la de alguien más."
          />
          {!!errors.form && (
            <Notice icon="alert-circle-outline" tone="bad" title={errors.form} testID="plan-form-error" />
          )}
          <Button
            title={plan ? 'Guardar cambios' : 'Publicar plan'}
            size="large"
            loading={saving}
            onPress={submit}
            testID="plan-form-submit"
          />
        </ScrollView>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

function Problem({ text, testID }: { text?: string; testID?: string }) {
  useAnnouncement(text, { onMount: true });
  if (!text) return null;
  return (
    <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite" testID={testID}>
      {text}
    </AppText>
  );
}

const MISSING = { title: 'el título', category: 'la categoría', place: 'el lugar', start: 'una hora válida', capacity: 'un cupo válido' };

/** «Falta el lugar.» o «Faltan el lugar y una hora válida.» */
const missingText = (errors: Errors): string => {
  const names = (Object.keys(MISSING) as (keyof typeof MISSING)[]).filter((key) => errors[key]).map((key) => MISSING[key]);
  const last = names.pop();
  return names.length ? `Faltan ${names.join(', ')} y ${last}.` : `Falta ${last}.`;
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.xl },
  group: { gap: spacing.sm },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  column: { flexGrow: 1, flexBasis: 140 },
  capacity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  capacityLabel: { flex: 1, gap: spacing.xs },
  step: { backgroundColor: colors.surfaceRaised },
  count: { minWidth: 32, textAlign: 'center' },
});
