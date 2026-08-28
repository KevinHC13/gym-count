/** Resultado explícito para operaciones que fallan de forma esperada (la red, un
 * rechazo del servidor). Los errores de programación siguen siendo excepciones. */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
