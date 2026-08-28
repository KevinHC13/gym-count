import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';

/**
 * Encabezado y cuerpo comunes a las pantallas con navegación.
 *
 * `back` es para las pantallas a las que no se llega por una pestaña: sin flecha, la
 * única salida sería el gesto del sistema, que no existe en escritorio y en un teléfono
 * con una mano ocupada tampoco es cómodo.
 */
export const Screen = ({
  title,
  back,
  action,
  children,
}: {
  title: string;
  back?: { to: string; label: string };
  action?: ReactNode;
  children?: ReactNode;
}) => (
  <main className="screen">
    <header className="screen__header">
      {back && (
        <Link to={back.to} aria-label={`Volver a ${back.label}`} className="icon-link">
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
      )}
      <h1 className="screen__title num">{title}</h1>
      {action}
    </header>
    {children}
  </main>
);

/** Estado vacío: una invitación a actuar, nunca una disculpa. Ver documento 05 §7. */
export const EmptyState = ({ text, action }: { text: string; action?: ReactNode }) => (
  <div className="empty-state">
    <p>{text}</p>
    {action}
  </div>
);
