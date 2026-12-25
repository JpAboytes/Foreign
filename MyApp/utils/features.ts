/**
 * Raites programados: la opción del menú, la parada de Inicio y la mudanza de «Pedir raite» desde el mapa.
 * Apagado hasta tener el envío de códigos y la revisión legal; mientras tanto el botón sigue en el mapa.
 */
export const raitesEnabled = (): boolean => process.env.EXPO_PUBLIC_RAITES_ENABLED === 'true';

/** Eventos y planes. Se enciende tras la revisión legal de los textos y la prueba en Android y iPhone. */
export const plansEnabled = (): boolean => process.env.EXPO_PUBLIC_PLANES_ENABLED === 'true';
