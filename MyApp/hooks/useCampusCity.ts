import { useEffect, useState } from 'react';
import { getCampus } from '../services/campusService';

/** Ciudad del campus elegido; undefined mientras carga, sin campus o si no se pudo leer. */
export function useCampusCity(campusId?: string | null): string | undefined {
  const [city, setCity] = useState<string>();

  useEffect(() => {
    setCity(undefined);
    if (!campusId) return;
    let active = true;
    getCampus(campusId)
      .then((campus) => active && setCity(campus?.city))
      // El servicio ya registra el error; el encabezado se queda sin ciudad.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campusId]);

  return city;
}
