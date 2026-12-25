import { useEffect, useState } from 'react';
import { Campus, getCampus } from '../services/campusService';

/** Campus elegido; undefined mientras carga, sin campus o si no se pudo leer. */
export function useCampus(campusId?: string | null): Campus | undefined {
  const [campus, setCampus] = useState<Campus>();

  useEffect(() => {
    setCampus(undefined);
    if (!campusId) return;
    let active = true;
    getCampus(campusId)
      .then((result) => active && setCampus(result ?? undefined))
      // El servicio ya registra el error; quien lo usa se queda sin campus.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campusId]);

  return campus;
}
