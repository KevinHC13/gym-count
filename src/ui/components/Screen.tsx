import type { ReactNode } from 'react';

/** Encabezado y cuerpo comunes a las pantallas con navegación. */
export const Screen = ({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) => (
  <main className="screen">
    <header className="screen__header">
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
