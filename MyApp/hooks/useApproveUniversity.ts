import { useRef, useState } from 'react';
import { useNavigation, useRouter } from 'expo-router';
import { approveUniversityRequest, type ApproveResult } from '../services/adminUniversityService';
import { logError } from '../services/monitoring';
import { Alert } from '../utils/alerts';
import { ObjectionableContentError } from '../utils/contentFilter';

export const SAVE_FAILED = ['No se guardó el cambio', 'Revisa tu conexión e inténtalo otra vez.'] as const;
export const ALREADY_RESOLVED = 'Esta solicitud ya se resolvió';

type FieldFailure = Exclude<ApproveResult, { status: 'ok' | 'already_resolved' }>;

/** Activar o unir. Al terminar regresa a la lista; `onFieldFailure` recibe lo que hay que corregir en el formulario. */
export function useApproveUniversity(onFieldFailure: (result: FieldFailure) => void) {
  const router = useRouter();
  const navigation = useNavigation();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const leave = () => {
    // Si ya regresó mientras se guardaba, otro «atrás» sacaría de la pantalla en la que está.
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/(drawer)/(adminTabs)/universities');
  };

  const approve = async (input: Parameters<typeof approveUniversityRequest>[0]) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const result = await approveUniversityRequest(input);
      if (result.status === 'ok') leave();
      else if (result.status === 'already_resolved') {
        Alert.alert(ALREADY_RESOLVED, undefined, [{ text: 'Entendido', onPress: leave }]);
      } else onFieldFailure(result);
    } catch (e) {
      if (e instanceof ObjectionableContentError) {
        Alert.alert('Revisa los textos', e.message);
      } else {
        logError('Error al resolver la solicitud de universidad', e);
        Alert.alert(...SAVE_FAILED);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return { saving, approve, leave };
}
