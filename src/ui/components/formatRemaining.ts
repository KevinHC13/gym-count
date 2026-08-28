/** `1:47`. Se redondea hacia arriba para que un descanso de 180 s empiece mostrando
 * 3:00 y no 2:59. */
export const formatRemaining = (ms: number): string => {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};
