/**
 * Lista de términos ofensivos para el filtro de contenido (Apple 1.2 / Google UGC).
 *
 * Criterios (la lista debe mantenerse corta y sin ambigüedad):
 * - Solo términos que son ofensivos casi siempre: insultos directos, ofensas
 *   discriminatorias, términos sexuales explícitos y amenazas.
 * - Se escriben en minúsculas; el filtro normaliza acentos, leetspeak, letras
 *   repetidas y separadores, y compara palabras completas (no subcadenas).
 *   La "ñ" se conserva (coño no es "cono").
 * - Los plurales (-s, -es) se reconocen solos; no hace falta listarlos.
 * - Las frases se escriben con espacios; coinciden como palabras consecutivas.
 *
 * Excluidos a propósito por tener usos inocentes o ser muy leves en es-MX:
 * "pito" (silbato, "me importa un pito"), "pinche", "chingar"/"chingada",
 * "cabron" (a veces cariñoso), "mierda", "coger" (verbo normal en España),
 * "zorra"/"perra" (animales), "pene"/"vagina" (anatomía), "violar" suelto,
 * "idiota"/"estupido", "dick"/"cock"/"pussy" (nombres o animales),
 * "vas a morir" (se usa en broma: "morir de risa").
 *
 * PENDIENTE: revisión de la lista por el dueño antes del lanzamiento.
 */

export const INSULTS_ES = [
  'pendejo',
  'pendeja',
  'culero',
  'culera',
  'imbecil',
  'gilipollas',
  'malparido',
  'malparida',
  'lameculos',
  'hdp',
  'hijo de puta',
  'hijo de la chingada',
  'hijodeputa',
  'hijueputa',
  'hijoeputa',
  'puta',
  'puto',
  'putita',
  'putito',
  'maricon',
  'marica',
  'joto',
  'mongolo',
];

export const SEXUAL_ES = [
  'verga',
  'coño',
  'pajero',
  'chupamela',
  'mamamela',
  'chupame la verga',
  'vete a la verga',
  'chinga tu madre',
  'chingatumadre',
];

export const THREATS_ES = [
  'te voy a matar',
  'voy a matarte',
  'te voy a asesinar',
  'te voy a violar',
  'voy a violarte',
  'te voy a partir la madre',
  'te voy a pegar un tiro',
  'ojala te mueras',
  'matate',
  'suicidate',
];

export const OFFENSIVE_EN = [
  'fuck',
  'fucker',
  'fucking',
  'motherfucker',
  'shit',
  'shithead',
  'bitch',
  'asshole',
  'dickhead',
  'cunt',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'kill yourself',
  'i will kill you',
  'i will rape you',
];

export const OBJECTIONABLE_TERMS: readonly string[] = [
  ...INSULTS_ES,
  ...SEXUAL_ES,
  ...THREATS_ES,
  ...OFFENSIVE_EN,
];
