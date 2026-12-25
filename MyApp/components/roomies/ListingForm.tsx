import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { usePreventRemove } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { campusLabel, type Campus } from '../../services/campusService';
import {
  HousingRuleError,
  PhotoUploadError,
  type HousingListing,
  type ListingInput,
} from '../../services/housingService';
import { pickImageFromLibrary } from '../../services/imageService';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  DESCRIPTION_MAX_LENGTH,
  joinLabels,
  kindFields,
  LISTING_KIND_LABELS,
  LISTING_KINDS,
  LISTING_SERVICE_LABELS,
  LISTING_SERVICES,
  LIVING_PREFERENCE_LABELS,
  MAX_STAY_MONTHS,
  validateListing,
  ZONE_MAX_LENGTH,
  type ListingKind,
  type ListingService,
  type LivingPreference,
} from '../../utils/housing';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import ChoiceGroup from '../ui/ChoiceGroup';
import DateField from '../ui/DateField';
import Field from '../ui/Field';
import SelectField from '../ui/SelectField';
import PhotoGrid, { photoKey, type FormPhoto } from './PhotoGrid';

const KIND_OPTIONS = LISTING_KINDS.map((value) => ({ value, label: LISTING_KIND_LABELS[value] }));

const NO_PREFERENCE = 'none';
const PREFERENCE_OPTIONS = [
  { value: NO_PREFERENCE, label: 'Sin preferencia' },
  { value: 'women', label: LIVING_PREFERENCE_LABELS.women },
  { value: 'men', label: LIVING_PREFERENCE_LABELS.men },
] as const;

const FURNISHED = 'furnished';
const INCLUDED_OPTIONS: { value: ListingService | typeof FURNISHED; label: string }[] = [
  ...LISTING_SERVICES.map((value) => ({ value, label: LISTING_SERVICE_LABELS[value] })),
  { value: FURNISHED, label: 'Amueblado' },
];

const STAY_OPTIONS = [
  { value: '', label: 'Sin mínimo' },
  ...Array.from({ length: MAX_STAY_MONTHS }, (_, i) => ({
    value: String(i + 1),
    label: i === 0 ? '1 mes' : `${i + 1} meses`,
  })),
];

const LABELS: Record<ListingKind, { zone: string; price: string; date: string }> = {
  room: { zone: 'Zona o colonia', price: 'Precio al mes, en pesos', date: 'Disponible desde' },
  whole_place: { zone: 'Zona o colonia', price: 'Precio al mes, en pesos', date: 'Disponible desde' },
  seeking: { zone: 'Zona donde buscas', price: 'Presupuesto máximo al mes, en pesos', date: 'Te mudas desde' },
};

type FormErrors = ReturnType<typeof validateListing> & { campusId?: string };

const FIELD_NAMES: Record<keyof FormErrors, string> = {
  campusId: 'campus',
  zone: 'zona',
  priceMxn: 'precio',
  availableFrom: 'fecha',
};

interface FormState extends Omit<ListingInput, 'campusId' | 'priceMxn' | 'availableFrom' | 'photos'> {
  campusId: string;
  priceMxn: number | null;
  availableFrom: string | null;
  photos: FormPhoto[];
}

type Props = {
  /** Anuncio que se edita; sin él, uno nuevo. */
  listing?: HousingListing;
  initialKind: ListingKind;
  initialCampusId: string;
  campuses: Campus[];
  onSubmit: (input: ListingInput) => Promise<void>;
  /** Ya se guardó y se puede salir sin pedir confirmación. */
  onSaved: () => void;
  onOpenMine: () => void;
};

const initialState = ({ listing, initialKind, initialCampusId }: Props): FormState =>
  listing
    ? { ...listing, photos: listing.photos }
    : {
        kind: initialKind,
        campusId: initialCampusId,
        zone: '',
        priceMxn: null,
        availableFrom: null,
        minStayMonths: null,
        services: [],
        furnished: false,
        livingPreference: null,
        description: '',
        photos: [],
      };

/** Lo que no aplica al tipo elegido no se manda, aunque se haya llenado antes de cambiarlo. */
const toInput = (form: FormState): ListingInput => {
  const fields = kindFields(form.kind);
  return {
    kind: form.kind,
    campusId: form.campusId,
    zone: form.zone,
    priceMxn: form.priceMxn as number,
    availableFrom: form.availableFrom as string,
    minStayMonths: fields.stay ? form.minStayMonths : null,
    services: fields.services ? form.services : [],
    furnished: fields.services && form.furnished,
    livingPreference: fields.preference ? form.livingPreference : null,
    description: form.description,
    photos: fields.photos ? form.photos.map((photo) => ('path' in photo ? { path: photo.path } : { uri: photo.uri })) : [],
  };
};

export default function ListingForm(props: Props) {
  const { listing, campuses, onSubmit, onSaved, onOpenMine } = props;
  const { bottom } = useSafeAreaInsets();
  const [form, setForm] = useState<FormState>(() => initialState(props));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<{ message: string; limit?: boolean } | null>(null);
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const submitting = useRef(false);

  usePreventRemove(dirty && !saved && !leaving, ({ repeat }) => {
    // Mientras se guarda no se sale: la publicación podría quedar a medias sin que se note.
    if (submitting.current) return;
    Alert.alert(
      listing ? '¿Descartar tus cambios?' : '¿Descartar tu publicación?',
      'Se perderá lo que escribiste.',
      [
        { text: 'Seguir editando', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: () => {
            setLeaving(true);
            repeat();
          },
        },
      ]
    );
  });

  // Se sale después del render en el que ya no se pide confirmación.
  useEffect(() => {
    if (saved) onSaved();
    // Solo al guardar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const change = (patch: Partial<FormState>) => {
    setDirty(true);
    setFailure(null);
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof FormErrors];
      return next;
    });
  };

  const addPhoto = async () => {
    try {
      const uri = await pickImageFromLibrary({ allowsEditing: false });
      if (!uri || form.photos.some((photo) => photoKey(photo) === uri)) return;
      change({ photos: [...form.photos, { uri }] });
    } catch {
      Alert.alert('No pudimos abrir tus fotos', 'Puedes publicar sin imágenes y agregarlas después.');
    }
  };

  const removePhotos = (keys: string[]) => {
    change({ photos: form.photos.filter((photo) => !keys.includes(photoKey(photo))) });
    setFailedPhotos((current) => current.filter((key) => !keys.includes(key)));
  };

  const submit = async () => {
    if (submitting.current) return;
    const found: FormErrors = {
      ...validateListing(form),
      ...(form.campusId ? {} : { campusId: 'Elige el campus.' }),
    };
    setErrors(found);
    setFailedPhotos([]);
    if (Object.keys(found).length > 0) {
      const names = (Object.keys(FIELD_NAMES) as (keyof FormErrors)[]).filter((key) => found[key]).map((key) => FIELD_NAMES[key]);
      setFailure({ message: `Falta o hay que corregir: ${joinLabels(names).toLowerCase()}.` });
      return;
    }
    submitting.current = true;
    setSaving(true);
    setFailure(null);
    try {
      await onSubmit(toInput(form));
      setSaved(true);
    } catch (error) {
      if (error instanceof PhotoUploadError) {
        setFailedPhotos(error.failedUris);
        setFailure({ message: `${error.message} Lo que escribiste sigue aquí.` });
      } else if (error instanceof HousingRuleError) {
        setFailure({ message: error.message, limit: error.rule === 'listing_limit' });
      } else if (error instanceof ObjectionableContentError) {
        setFailure({ message: error.message });
      } else {
        logError('Error guardando el anuncio', error);
        setFailure({ message: 'No pudimos guardar tu publicación. Revisa tu internet e inténtalo de nuevo.' });
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const fields = kindFields(form.kind);
  const labels = LABELS[form.kind];
  const campusOptions = campuses.map((campus) => ({ value: campus.id, label: campusLabel(campus) }));
  // El campus de un anuncio viejo pudo dejar de estar activo.
  if (listing && !campuses.some((campus) => campus.id === listing.campusId)) {
    campusOptions.unshift({ value: listing.campusId, label: listing.campusLabel });
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
      >
        <ChoiceGroup
          label="¿Qué quieres publicar?"
          options={KIND_OPTIONS}
          isSelected={(kind) => kind === form.kind}
          onPress={(kind) => change({ kind })}
          testID="listing-kind"
        />
        {fields.photos && (
          <PhotoGrid
            photos={form.photos}
            failedKeys={failedPhotos}
            onAdd={addPhoto}
            onRemove={(key) => removePhotos([key])}
          />
        )}
        <SelectField
          label="Campus"
          icon="school-outline"
          value={form.campusId}
          options={form.campusId ? campusOptions : [{ value: '', label: 'Elegir campus' }, ...campusOptions]}
          onChange={(campusId) => change({ campusId })}
          error={errors.campusId}
          testID="listing-campus"
        />
        <Field
          label={labels.zone}
          hint="Solo la zona. No escribas calle, número ni teléfono."
          value={form.zone}
          onChangeText={(zone) => change({ zone })}
          error={errors.zone}
          maxLength={ZONE_MAX_LENGTH}
          autoCapitalize="words"
          testID="listing-zone"
        />
        <Field
          label={labels.price}
          keyboardType="number-pad"
          value={form.priceMxn === null ? '' : String(form.priceMxn)}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, '');
            change({ priceMxn: digits ? Number(digits) : null });
          }}
          error={errors.priceMxn}
          maxLength={6}
          testID="listing-price"
        />
        <DateField
          label={labels.date}
          emptyLabel="Elegir fecha"
          value={form.availableFrom}
          onChange={(availableFrom) => change({ availableFrom })}
          error={errors.availableFrom}
          testID="listing-date"
        />
        {fields.stay && (
          <SelectField
            label="Estancia mínima"
            value={form.minStayMonths ? String(form.minStayMonths) : ''}
            options={STAY_OPTIONS}
            onChange={(months) => change({ minStayMonths: months ? Number(months) : null })}
            testID="listing-stay"
          />
        )}
        {fields.services && (
          <ChoiceGroup
            label="Incluye"
            options={INCLUDED_OPTIONS}
            isSelected={(item) => (item === FURNISHED ? form.furnished : form.services.includes(item))}
            onPress={(item) =>
              item === FURNISHED
                ? change({ furnished: !form.furnished })
                : change({
                    services: form.services.includes(item)
                      ? form.services.filter((service) => service !== item)
                      : [...form.services, item],
                  })
            }
            testID="listing-includes"
          />
        )}
        {fields.preference && (
          <ChoiceGroup
            label="Prefiero compartir con (opcional)"
            options={PREFERENCE_OPTIONS}
            isSelected={(item) => item === (form.livingPreference ?? NO_PREFERENCE)}
            onPress={(item) => change({ livingPreference: item === NO_PREFERENCE ? null : (item as LivingPreference) })}
            testID="listing-preference"
          />
        )}
        <Field
          label="Descripción (opcional)"
          value={form.description}
          onChangeText={(description) => change({ description })}
          maxLength={DESCRIPTION_MAX_LENGTH}
          multiline
          testID="listing-description"
        />
        {!listing && (
          <AppText variant="detail" color={colors.textMuted}>
            Se publica por 30 días. Puedes tener hasta 3 activas.
          </AppText>
        )}
        {failure && (
          <View style={styles.failure} testID="listing-failure">
            <AppText color={colors.pink} accessibilityRole="alert">
              {failure.message}
            </AppText>
            {failedPhotos.length > 0 && (
              <Button
                title={failedPhotos.length === 1 ? 'Quitar foto' : 'Quitar esas fotos'}
                variant="secondary"
                onPress={() => removePhotos(failedPhotos)}
                testID="listing-remove-failed"
              />
            )}
            {failure.limit && <Button title="Ver mis anuncios" variant="secondary" onPress={onOpenMine} />}
          </View>
        )}
        <Button
          title={failedPhotos.length > 0 ? 'Reintentar' : listing ? 'Guardar cambios' : 'Publicar'}
          size="large"
          loading={saving || saved}
          onPress={submit}
          testID="listing-submit"
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.xl, padding: spacing.lg },
  failure: { gap: spacing.md, alignItems: 'flex-start' },
});
