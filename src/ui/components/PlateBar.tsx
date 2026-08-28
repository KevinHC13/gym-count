import { plateBreakdown } from '@/domain/rules/plates';

/** Color de cada disco, tomado de los discos de competencia. Ver documento 05 §2.1. */
const PLATE_COLORS: Record<string, string> = {
  '25': 'var(--plate-25)',
  '20': 'var(--plate-20)',
  '15': 'var(--plate-15)',
  '10': 'var(--plate-10)',
  '5': 'var(--plate-5)',
  '2.5': 'var(--plate-2-5)',
  '1.25': 'var(--plate-1-25)',
};

interface Props {
  totalKg: number | null;
  barKg: number;
  availableKg: number[];
  onOpenCalculator?: () => void;
}

/**
 * El elemento firma de la app: la carga de la barra, dibujada con los colores reales de
 * los discos. Es decorativa y redundante —siempre acompaña a un número—, así que va
 * oculta para lectores de pantalla. Ver documento 05 §1.3 y §6.
 */
export const PlateBar = ({ totalKg, barKg, availableKg, onOpenCalculator }: Props) => {
  if (totalKg === null || totalKg <= barKg) return <div className="plate-bar" aria-hidden="true" />;

  const { perSide, remainderKg } = plateBreakdown(totalKg, barKg, availableKg);
  const loadedKg = perSide.reduce((sum, plate) => sum + plate, 0) + Math.abs(remainderKg) / 2;

  const bar = (
    <div className="plate-bar" aria-hidden="true">
      {/* De mayor a menor, que es el orden en que se cargan desde el centro. */}
      {perSide.map((plate, index) => (
        <span
          key={`${plate}-${index}`}
          className="plate-bar__segment"
          style={{
            flexGrow: plate / loadedKg,
            background: PLATE_COLORS[String(plate)] ?? 'var(--iron)',
          }}
        />
      ))}
      {remainderKg > 0 && (
        <span
          className="plate-bar__segment plate-bar__segment--remainder"
          style={{ flexGrow: remainderKg / 2 / loadedKg }}
        />
      )}
    </div>
  );

  if (!onOpenCalculator) return bar;

  return (
    <button
      type="button"
      className="plate-bar__button"
      aria-label={`Ver discos de ${totalKg} kg`}
      onClick={onOpenCalculator}
    >
      {bar}
    </button>
  );
};
