/**
 * ¿La base rechazó la escritura, de modo que la fila seguro no existe? Sirve para borrar fotos ya subidas sin romper
 * una publicación viva. Exige `code` de PostgREST/Postgres y estado 4xx: en un fallo de red supabase-js deja `code`
 * vacío (status 0), y ante un 5xx o un error del gateway no se sabe si la fila se guardó.
 */
export const isRejectedByDatabase = (error: { code?: string } | null, status: number): boolean =>
  Boolean(error?.code) && status >= 400 && status < 500;

/**
 * La fila ya existe con ese id. Cuando el id se creó en el teléfono, es que un intento anterior sí llegó y solo se
 * perdió la respuesta.
 */
export const isAlreadySaved = (error: { code?: string } | null): boolean => error?.code === '23505';
