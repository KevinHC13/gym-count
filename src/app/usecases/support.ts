/** Índice por id para pasar catálogos a las reglas de dominio, que no leen del store. */
export const indexById = <K extends string, V extends { id: K }>(items: V[]): Map<K, V> =>
  new Map(items.map((item) => [item.id, item]));

/** Última posición ocupada, para agregar al final sin huecos. */
export const lastPosition = (items: { position: number }[]): number =>
  items.reduce((max, item) => Math.max(max, item.position), 0);

export const byPosition = <T extends { position: number }>(a: T, b: T): number =>
  a.position - b.position;
