/** Epley. Se elige por ser la más usada y la más simple de explicar.
 * Ver documento 04 §4. */
export const e1rm = (weightKg: number, reps: number): number =>
  reps <= 1 ? weightKg : weightKg * (1 + reps / 30);

/** Arriba de 15 repeticiones la estimación deja de ser informativa y no se muestra. */
export const e1rmIsMeaningful = (reps: number): boolean => reps >= 1 && reps <= 15;

/** Para ejercicios `bodyweight` con carga: la carga real es el cuerpo más el lastre
 * (o menos la asistencia, que llega como `addedKg` negativo). */
export const e1rmBodyweight = (addedKg: number, reps: number, bodyWeightKg: number): number =>
  e1rm(bodyWeightKg + addedKg, reps);
