/** Normalización de nombres para detectar duplicados. Equivale al índice único
 * `(user_id, lower(name))` de Postgres: distingue acentos, no distingue mayúsculas.
 * Ver documento 01 §3.2. */
export const normalizeName = (name: string): string => name.trim().toLocaleLowerCase('es');

export const sameName = (a: string, b: string): boolean => normalizeName(a) === normalizeName(b);
