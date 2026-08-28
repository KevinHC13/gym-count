import { v7 as uuidv7 } from 'uuid';
import type { Clock, Ids } from '@/ports';

/** Reloj del sistema. Es el único lugar de la app donde se llama a `new Date()`. */
export const makeSystemClock = (): Clock => ({
  now: () => new Date().toISOString(),
});

/** UUID v7: generado en el cliente y ordenado en el tiempo, para que los índices no se
 * fragmenten y dos dispositivos offline no colisionen. Ver documento 01 §2. */
export const makeUuidIds = (): Ids => ({
  newId: <T extends string>() => uuidv7() as T,
});
