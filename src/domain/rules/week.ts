/** Partes de la fecha civil de un instante en una zona horaria dada. */
interface CivilDate {
  year: number;
  month: number; // 1-12
  day: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timezone: string): Intl.DateTimeFormat => {
  const cached = formatterCache.get(timezone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  formatterCache.set(timezone, created);
  return created;
};

/** Instante ISO → fecha civil en la zona. Se usa Intl y no aritmética de offsets
 * porque el offset cambia con el horario de verano. */
export function civilDateIn(iso: string, timezone: string): CivilDate {
  // en-CA da 'YYYY-MM-DD', el único formato que no depende del orden local.
  const [year, month, day] = formatterFor(timezone).format(new Date(iso)).split('-').map(Number);
  return { year: year!, month: month!, day: day! };
}

const pad = (n: number): string => String(n).padStart(2, '0');

export const formatISODate = ({ year, month, day }: CivilDate): string =>
  `${year}-${pad(month)}-${pad(day)}`;

/**
 * Clave de agrupación semanal: la fecha del lunes de la semana que contiene `iso`,
 * en `timezone`. Es la única función que calcula semanas en toda la app.
 *
 * La aritmética corre sobre la fecha civil ya resuelta (con `Date.UTC`, que no tiene
 * horario de verano), así que una semana que cruza un cambio de horario sigue
 * cayendo en el mismo lunes.
 */
export function weekKey(iso: string, timezone: string): string {
  const civil = civilDateIn(iso, timezone);
  const utc = Date.UTC(civil.year, civil.month - 1, civil.day);
  const dow = (new Date(utc).getUTCDay() + 6) % 7; // lunes = 0
  const monday = new Date(utc - dow * 86_400_000);
  return formatISODate({
    year: monday.getUTCFullYear(),
    month: monday.getUTCMonth() + 1,
    day: monday.getUTCDate(),
  });
}
