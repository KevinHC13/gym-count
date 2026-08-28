/**
 * Suscripción a un valor que cambia. Es el puerto que evita que `liveQuery` de Dexie
 * llegue a los componentes: el adaptador Dexie lo implementa envolviendo `liveQuery`
 * y el de memoria con un emitter. Ver documento 02 §5.1.
 */
export interface Watchable<T> {
  /** Devuelve la función para cancelar la suscripción. */
  subscribe(next: (value: T) => void): () => void;
}
