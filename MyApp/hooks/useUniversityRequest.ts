import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '../context/UserContext';
import { updateUserProfile } from '../services/profileService';
import {
  getMyUniversityRequest,
  submitUniversityRequest,
  type SubmitRequestResult,
  type UniversityRequest,
} from '../services/universityService';
import { logError } from '../services/monitoring';
import { ObjectionableContentError } from '../utils/contentFilter';
import { confirmedAccountEmail, isCompleteEmail, universityKey } from '../utils/universities';
import { SEND_ERRORS, useEmailCode } from './useEmailCode';

export type RequestFields = { name: string; campus: string; city: string; state: string; email: string };
export type RequestErrors = Partial<Record<keyof RequestFields | 'form', string>>;

type CampusExists = Extract<SubmitRequestResult, { status: 'campus_exists' }>;

type Options = {
  /** Lo que ya se había escrito en otra pantalla. */
  initial: { name?: string; email?: string };
  /** La solicitud está en revisión: recién mandada o porque ya había una. */
  onInReview: () => void;
  onCampusExists: (campus: CampusExists, email: string | null) => void;
  /** No se pudo mandar; los datos siguen en el formulario. */
  onFailed: (retry: () => void) => void;
  onObjectionable: (message: string) => void;
};

const EMPTY: RequestFields = { name: '', campus: '', city: '', state: '', email: '' };

// Lo que se escribió la vez anterior, si no se aprobó y no se está pidiendo otra universidad.
const startingFields = (
  previous: UniversityRequest | null,
  initial: Options['initial'],
  /** Universidad escrita a mano en el perfil. */
  profileName: string,
  accountEmail: string | null,
): RequestFields => {
  const reusable =
    previous &&
    (previous.status === 'rejected' || previous.status === 'awaiting_code') &&
    (!initial.name || universityKey(initial.name) === universityKey(previous.name));
  const base = reusable
    ? { name: previous.name, campus: previous.campus, city: previous.city, state: previous.state, email: previous.email ?? '' }
    : EMPTY;
  return { ...base, name: base.name || initial.name || profileName, email: initial.email || base.email || accountEmail || '' };
};

const missingFields = (fields: RequestFields, withoutEmail: boolean): RequestErrors => {
  const errors: RequestErrors = {};
  if (!universityKey(fields.name)) errors.name = 'Escribe el nombre de tu universidad.';
  if (!universityKey(fields.campus)) errors.campus = 'Escribe tu campus.';
  if (!universityKey(fields.city)) errors.city = 'Escribe la ciudad.';
  if (!fields.state) errors.state = 'Elige el estado.';
  if (!withoutEmail && !fields.email.trim()) errors.email = 'Escribe tu correo o marca la opción de abajo.';
  else if (!withoutEmail && !isCompleteEmail(fields.email)) errors.email = SEND_ERRORS.invalid_email;
  return errors;
};

const REJECTIONS: Partial<Record<SubmitRequestResult['status'], RequestErrors>> = {
  invalid_text: { form: 'Revisa el nombre, el campus y la ciudad.' },
  invalid_state: { state: 'Elige el estado.' },
  invalid_email: { email: SEND_ERRORS.invalid_email },
  personal_email: { email: 'Ese correo es personal. Usa el de tu universidad o marca la opción de abajo.' },
  email_taken: { email: 'Ese correo ya verificó otra cuenta.' },
};

/** Formulario para pedir que se agregue una universidad o un campus, con el código si el correo lo necesita. */
export function useUniversityRequest({ initial, onInReview, onCampusExists, onFailed, onObjectionable }: Options) {
  const { user, userProfile, refreshProfile } = useUser();
  const userId = user?.id;
  const accountEmail = confirmedAccountEmail(user);

  const [loading, setLoading] = useState(true);
  const [start, setStart] = useState<RequestFields>(EMPTY);
  const [fields, setFields] = useState<RequestFields>(EMPTY);
  const [withoutEmail, setWithoutEmail] = useState(false);
  const [errors, setErrors] = useState<RequestErrors>({});
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [submitting, setSubmitting] = useState(false);
  const working = useRef(false);

  // Solo al abrir: después manda lo que la persona escribe.
  const open = useRef({ initial, profileName: userProfile?.campusId ? '' : (userProfile?.university ?? ''), accountEmail, onInReview });
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getMyUniversityRequest(userId)
      .catch((e) => {
        // Se puede pedir igual; si ya había una abierta, el servidor lo dice al mandarla.
        logError('Error buscando la solicitud de universidad', e);
        return null;
      })
      .then((previous) => {
        if (!active) return;
        if (previous?.status === 'in_review') {
          open.current.onInReview();
          return;
        }
        const next = startingFields(previous, open.current.initial, open.current.profileName, open.current.accountEmail);
        setStart(next);
        setFields(next);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const sent = useCallback(async () => {
    // Mientras se revisa, el perfil muestra el nombre que pidió. Con campus elegido no se toca.
    if (userId && !userProfile?.campusId) {
      try {
        await updateUserProfile(userId, { university: fields.name.trim() });
        await refreshProfile();
      } catch (e) {
        logError('Error guardando la universidad solicitada en el perfil', e);
      }
    }
    onInReview();
  }, [userId, userProfile?.campusId, fields.name, refreshProfile, onInReview]);

  const code = useEmailCode(
    () => void sent(),
    async () => (userId && (await getMyUniversityRequest(userId))?.status === 'in_review' ? { status: 'in_review' } : null),
  );

  const change = (field: keyof RequestFields, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const submit = async () => {
    if (working.current) return;
    const missing = missingFields(fields, withoutEmail);
    setErrors(missing);
    if (Object.keys(missing).length) return;

    const email = withoutEmail ? null : fields.email.trim();
    working.current = true;
    setSubmitting(true);
    try {
      const result = await submitUniversityRequest({
        name: fields.name.trim(),
        campus: fields.campus.trim(),
        city: fields.city.trim(),
        state: fields.state,
        email,
      });
      if (result.status === 'in_review') await sent();
      else if (result.status === 'already_open') {
        // Si es la misma, llegó en un intento cuya respuesta se perdió: al perfil todavía le falta el nombre.
        const opened = userId ? await getMyUniversityRequest(userId).catch(() => null) : null;
        if (opened && universityKey(opened.name) === universityKey(fields.name)) await sent();
        else onInReview();
      }
      else if (result.status === 'campus_exists') onCampusExists(result, email);
      else if (result.status === 'code_required' && email) {
        const status = code.canReuse(email) ? 'ok' : await code.send(email);
        if (status === 'ok') setStep('code');
        else if (status === 'unavailable' || status === 'unknown_domain') onFailed(submit);
        else setErrors({ email: SEND_ERRORS[status] });
      } else setErrors(REJECTIONS[result.status] ?? {});
    } catch (e) {
      if (e instanceof ObjectionableContentError) {
        onObjectionable(e.message);
      } else {
        logError('Error mandando la solicitud de universidad', e);
        onFailed(submit);
      }
    } finally {
      working.current = false;
      setSubmitting(false);
    }
  };

  /** Pone en el perfil un campus que ya está en la lista. */
  const chooseCampus = async (campusId: string, university: string): Promise<void> => {
    if (!userId) return;
    await updateUserProfile(userId, { campusId, university });
    await refreshProfile();
  };

  const needsCode = !withoutEmail && fields.email.trim().toLowerCase() !== accountEmail;

  return {
    loading,
    fields,
    change,
    errors,
    withoutEmail,
    setWithoutEmail: (value: boolean) => {
      setWithoutEmail(value);
      setErrors((current) => ({ ...current, email: undefined }));
    },
    /** El correo se confirma con un código; si no, se manda directo. */
    needsCode,
    dirty: withoutEmail || (Object.keys(start) as (keyof RequestFields)[]).some((key) => fields[key] !== start[key]),
    hasCampus: !!userProfile?.campusId,
    submitting,
    submit,
    step,
    code,
    editFields: () => {
      code.clear();
      setStep('form');
    },
    chooseCampus,
  };
}
