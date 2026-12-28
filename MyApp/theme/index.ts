import type { TextStyle } from 'react-native';

/**
 * Tema único de Foreign (docs/specs/2026-12-23-rediseno.md).
 * Las pantallas y piezas toman de aquí colores, letra, redondeos y espacios; no los escriben a mano.
 */
export const colors = {
  background: '#121212',
  surface: '#1e1e1e',
  surfaceRaised: '#2a2a2a',
  primary: '#bb86fc',
  wine: '#4f0c2e',
  pink: '#ff4081',
  /** Papel de las postales. */
  paper: '#f3ecff',
  paperMuted: '#4a4055',
  paperLine: '#7a5bb0',
  text: '#ffffff',
  textMuted: '#b8b8b8',
  /** Texto e iconos sobre `primary`, `paper` o blanco. */
  onLight: '#121212',
  outline: '#3a3a3a',
  unread: '#ff3b30',
  star: '#ffd54f',
  /** Fondo de las iniciales de quien no tiene foto. */
  avatars: ['#7a4a2e', '#2e5f7a', '#3f6b45', '#7a2e5f', '#5a4a8a'],
  /** Fondo translúcido para píldoras sobre fotos y sellos. */
  glass: 'rgba(18,18,18,0.6)',
  /** Fondo de los avisos y diálogos sobre la pantalla. */
  scrim: 'rgba(0,0,0,0.6)',
} as const;

/** Oscurecido de las fotos con texto: [altura desde arriba en %, opacidad]. El texto va de `textFrom` hacia abajo. */
export const photoShade = {
  stops: [[25, 0], [50, 0.62], [100, 0.94]],
  textFrom: 50,
} as const;

/** Lo mismo, pero pegado al texto: el degradado empieza `fade` puntos arriba de él y deja libre el resto de la foto. */
export const textShade = { fade: 96, from: 0.62, to: 0.94 } as const;

export const gradients = {
  photoShade: `linear-gradient(to bottom, ${photoShade.stops.map(([at, alpha]) => `rgba(18,18,18,${alpha}) ${at}%`).join(', ')})`,
  textShade: `linear-gradient(to bottom, rgba(18,18,18,0), rgba(18,18,18,${textShade.from}) ${textShade.fade}px, rgba(18,18,18,${textShade.to}))`,
  /** Arriba de las fotos que llegan hasta la barra de estado. */
  statusShade: 'linear-gradient(to bottom, rgba(18,18,18,0.5), rgba(18,18,18,0))',
} as const;

export const shadows = {
  floating: '0 8px 24px rgba(0,0,0,0.45)',
} as const;

/** Con fuentes estáticas el peso va en el nombre: no uses `fontWeight`. */
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  semibold: 'PlusJakartaSans_600SemiBold',
} as const;

export const type = {
  display: { fontFamily: fonts.semibold, fontSize: 34, lineHeight: 40 },
  title: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30 },
  headline: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 },
  detail: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17 },
} as const satisfies Record<string, TextStyle>;

export const radius = {
  small: 12,
  photo: 24,
  card: 32,
  full: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Tamaño mínimo de todo lo que se toca. */
export const touchTarget = 44;

export const motion = {
  fast: 150,
  base: 250,
} as const;
