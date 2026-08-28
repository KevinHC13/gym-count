import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Hoja modal desde abajo. Todas las creaciones y ediciones cortas viven aquí, no en
 * rutas: abrir una ruta para escribir un nombre pierde el contexto de dónde estabas.
 * Ver documento 05 §3.7.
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
        <h2 className="sheet__title num">{title}</h2>
        {children}
      </div>
    </div>
  );
};
