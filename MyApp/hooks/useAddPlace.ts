import { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { Alert } from '../utils/alerts';
import * as ImagePicker from 'expo-image-picker';
import { createLocation, PlaceVisibility } from '../services/mapService';
import { ObjectionableContentError } from '../utils/contentFilter';
import type { Coords } from '../utils/geo';
import type { PlaceCategory } from '../utils/places';

import { logError } from '../services/monitoring';

export interface PlaceDraft {
  name: string;
  description: string;
  category: PlaceCategory | null;
  visibility: PlaceVisibility;
  images: string[];
  /** 0 = sin elegir. */
  stars: number;
}

const EMPTY_DRAFT: PlaceDraft = {
  name: '',
  description: '',
  category: null,
  visibility: 'community',
  images: [],
  stars: 0,
};

const MAX_IMAGES = 5;

/** Flujo «Agregar lugar»: se activa, se mantiene presionado el mapa y se llena el formulario. */
export function useAddPlace(currentUserId: string | null, onSaved: () => void) {
  const [isAddingPlace, setIsAddingPlace] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [draft, setDraft] = useState<PlaceDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Id del lugar que se está guardando. Reintentar sin cambios lo reusa: si se cortó la red, pudo haber llegado.
  const placeId = useRef<string | null>(null);

  const updateDraft = (changes: Partial<PlaceDraft>) => {
    placeId.current = null;
    setDraft((prev) => ({ ...prev, ...changes }));
    setError('');
  };

  const reset = () => {
    placeId.current = null;
    setIsAddingPlace(false);
    setCoords(null);
    setDraft(EMPTY_DRAFT);
    setError('');
  };

  const toggleAddingPlace = () => (isAddingPlace ? reset() : setIsAddingPlace(true));

  const handleLongPress = (event: { nativeEvent: { coordinate: Coords } }) => {
    if (isAddingPlace) setCoords(event.nativeEvent.coordinate);
  };

  const save = async () => {
    if (!coords || !currentUserId || saving) return;
    if (!draft.name.trim()) return setError('Escribe el nombre del lugar.');
    if (!draft.category) return setError('Elige una categoría.');
    if (!draft.stars) return setError('Elige tu calificación.');

    setSaving(true);
    setError('');
    placeId.current ??= Crypto.randomUUID();
    try {
      await createLocation(currentUserId, {
        id: placeId.current,
        title: draft.name,
        description: draft.description,
        coords,
        types: [draft.category],
        visibility: draft.visibility,
        rating: draft.stars,
        images: draft.images,
      });
      reset();
      onSaved();
    } catch (e) {
      if (!(e instanceof ObjectionableContentError)) logError('Error guardando lugar', e);
      setError(
        e instanceof ObjectionableContentError ? e.message : 'No pudimos guardar el lugar. Intenta de nuevo.'
      );
    } finally {
      setSaving(false);
    }
  };

  const pickImages = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 1,
        selectionLimit: MAX_IMAGES,
      });
      if (!result.canceled) updateDraft({ images: result.assets.slice(0, MAX_IMAGES).map((asset) => asset.uri) });
    } catch (e) {
      logError('Error seleccionando imágenes', e);
      Alert.alert('Error', 'No pudimos abrir tus fotos.');
    }
  };

  return {
    isAddingPlace,
    formVisible: !!coords,
    draft,
    updateDraft,
    saving,
    error,
    handleLongPress,
    toggleAddingPlace,
    // Mientras guarda no se cierra: el lugar ya va en camino y se perdería el aviso si falla.
    cancel: () => {
      if (!saving) reset();
    },
    save,
    pickImages,
  };
}
