import { Sheet } from './Sheet';

/**
 * Confirmación de una acción que destruye algo. El texto dice qué se pierde, no
 * "¿estás seguro?", y el botón repite el verbo de la acción. Ver documento 05 §7.
 *
 * Solo se usa donde no hay deshacer: abandonar una sesión, archivar una rutina.
 */
export const ConfirmSheet = ({
  title,
  text,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Sheet title={title} onClose={onClose}>
    <p className="confirm__text">{text}</p>
    <div className="form__actions">
      <button type="button" className="button button--danger" onClick={onConfirm}>
        {confirmLabel}
      </button>
      <button type="button" className="button" onClick={onClose}>
        Cancelar
      </button>
    </div>
  </Sheet>
);
