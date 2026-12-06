import { describe, it, expect } from '@jest/globals';
import {
  findObjectionableTerms,
  containsObjectionableContent,
  maskObjectionableContent,
  assertCleanContent,
  ObjectionableContentError,
  isServerObjectionableContentError,
  mapServerContentError,
} from '../contentFilter';

describe('contentFilter: detección', () => {
  it('detecta insultos en español y en inglés', () => {
    expect(findObjectionableTerms('eres un pendejo')).toEqual(['pendejo']);
    expect(containsObjectionableContent('Qué CULERO eres')).toBe(true);
    expect(containsObjectionableContent('fuck you')).toBe(true);
  });

  it('detecta frases y amenazas', () => {
    expect(findObjectionableTerms('Te voy a matar mañana')).toEqual(['te voy a matar']);
    expect(containsObjectionableContent('hijo de puta')).toBe(true);
    expect(containsObjectionableContent('ojalá te mueras')).toBe(true);
  });

  it('ignora acentos y mayúsculas', () => {
    expect(containsObjectionableContent('MARICÓN')).toBe(true);
    expect(containsObjectionableContent('imbécil')).toBe(true);
    expect(containsObjectionableContent('COÑO')).toBe(true);
  });

  it('resuelve leetspeak', () => {
    expect(containsObjectionableContent('p3nd3j0')).toBe(true);
    expect(containsObjectionableContent('put@')).toBe(true);
    expect(containsObjectionableContent('cul3r0')).toBe(true);
    expect(containsObjectionableContent('$h1t')).toBe(true);
    expect(containsObjectionableContent('5h1t')).toBe(true);
    expect(containsObjectionableContent('v3rg4')).toBe(true);
  });

  it('colapsa letras repetidas', () => {
    expect(containsObjectionableContent('putoooooo')).toBe(true);
    expect(containsObjectionableContent('pendeeejo')).toBe(true);
  });

  it('ignora signos y separadores dentro de la palabra', () => {
    expect(containsObjectionableContent('p.u.t.o')).toBe(true);
    expect(containsObjectionableContent('p-e-n-d-e-j-o')).toBe(true);
    expect(containsObjectionableContent('p u t o')).toBe(true);
    expect(containsObjectionableContent('eres puta!!!')).toBe(true);
    expect(containsObjectionableContent('"pendejo",')).toBe(true);
  });

  it('reconoce plurales', () => {
    expect(containsObjectionableContent('son unos putos')).toBe(true);
    expect(containsObjectionableContent('maricones')).toBe(true);
  });

  it('devuelve cada término una sola vez', () => {
    expect(findObjectionableTerms('puto puto PUTO')).toEqual(['puto']);
  });

  it('texto vacío o nulo no coincide', () => {
    expect(findObjectionableTerms('')).toEqual([]);
    expect(containsObjectionableContent(undefined as unknown as string)).toBe(false);
  });
});

describe('contentFilter: falsos positivos (Scunthorpe)', () => {
  const clean = [
    'computadora',
    'disputa',
    'reputación',
    'Culiacán',
    'Me gusta mi computadora nueva',
    'Hay una disputa por la renta',
    'Estudio en Culiacán y Puebla',
    'Niger y Nigeria son países de África',
    'Classic assassin class, pass the assessment',
    'Shitake y mushitos',
    'La puerta del cono de tráfico',
    'Escribe tu reputa',
    'Voy a matar el tiempo leyendo',
    'Te voy a mostrar el campus',
    'Hola, ¿alguien conoce una buena papelería cerca de la Facultad de Ingeniería?',
    '¿Vas a morir de risa? 3 de 5 estrellas, 100% recomendado',
    'pito',
    'Es un cabrón buen amigo',
  ];
  it.each(clean)('no marca "%s"', (text) => {
    expect(containsObjectionableContent(text)).toBe(false);
  });
});

describe('contentFilter: enmascarado', () => {
  it('reemplaza con asteriscos y conserva el resto', () => {
    expect(maskObjectionableContent('eres un pendejo, adiós')).toBe('eres un *******, adiós');
  });
  it('enmascara frases completas y variantes disfrazadas', () => {
    expect(maskObjectionableContent('Te voy a matar!')).toBe('** *** * *****!');
    expect(maskObjectionableContent('p.u.t.o ya')).toBe('******* ya');
  });
  it('no cambia texto limpio', () => {
    expect(maskObjectionableContent('Hola a todos')).toBe('Hola a todos');
    expect(maskObjectionableContent('')).toBe('');
  });
});

describe('contentFilter: assertCleanContent', () => {
  it('lanza ObjectionableContentError con el mensaje es-MX', () => {
    expect(() => assertCleanContent('eres puta')).toThrow(ObjectionableContentError);
    expect(() => assertCleanContent('eres puta')).toThrow(
      'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
    );
  });
  it('es instancia de Error', () => {
    try {
      assertCleanContent('fuck');
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect((e as Error).name).toBe('ObjectionableContentError');
    }
  });
  it('no lanza con texto limpio, vacío o nulo', () => {
    expect(() => assertCleanContent('Hola, ¿cómo estás?')).not.toThrow();
    expect(() => assertCleanContent('')).not.toThrow();
    expect(() => assertCleanContent(undefined)).not.toThrow();
    expect(() => assertCleanContent(null)).not.toThrow();
  });
});

describe('contentFilter: error del servidor', () => {
  const serverError = {
    code: 'P0001',
    message: 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.',
    hint: 'objectionable_content',
  };
  it('reconoce el error del trigger de Postgres', () => {
    expect(isServerObjectionableContentError(serverError)).toBe(true);
    expect(isServerObjectionableContentError({ code: 'P0001', message: serverError.message })).toBe(true);
  });
  it('ignora otros errores', () => {
    expect(isServerObjectionableContentError({ code: 'P0001', message: 'otro' })).toBe(false);
    expect(isServerObjectionableContentError({ code: '42501', message: 'permission denied' })).toBe(false);
    expect(isServerObjectionableContentError(null)).toBe(false);
    expect(isServerObjectionableContentError('texto')).toBe(false);
  });
  it('mapServerContentError devuelve ObjectionableContentError o el mismo error', () => {
    expect(mapServerContentError(serverError)).toBeInstanceOf(ObjectionableContentError);
    const other = new Error('x');
    expect(mapServerContentError(other)).toBe(other);
  });
});
