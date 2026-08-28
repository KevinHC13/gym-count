import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/**
 * Hoja modal desde abajo. Todas las creaciones y ediciones cortas viven aquí, no en
 * rutas: abrir una ruta para escribir un nombre pierde el contexto de dónde estabas.
 * Ver documento 05 §3.7.
 *
 * El encabezado queda fijo al desplazar y lleva cierre explícito: una lista larga
 * —el catálogo de ejercicios— empujaba el título fuera de la vista y dejaba al usuario
 * sin saber qué estaba eligiendo ni cómo salir sin elegir.
 */
export const Sheet = ({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) => {
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={dialog}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet__handle" aria-hidden="true" />
        <div className="sheet__header">
          <h2 className="sheet__title num">{title}</h2>
          <button type="button" className="sheet__close" aria-label="Cerrar" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  );
};
