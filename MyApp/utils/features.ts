/**
 * Raites programados: la opción del menú, la parada de Inicio y la mudanza de «Pedir raite» desde el mapa.
 * Se enciende junto con la entrega de privacidad y términos; mientras tanto el botón sigue en el mapa.
 */
export const raitesEnabled = (): boolean => process.env.EXPO_PUBLIC_RAITES_ENABLED === 'true';

/** Eventos y planes. Se enciende cuando el chat del plan y los textos de privacidad estén listos. */
export const plansEnabled = (): boolean => process.env.EXPO_PUBLIC_PLANES_ENABLED === 'true';
