import { Outlet } from 'react-router';
import { BottomNav } from './BottomNav';

/** Cascarón con navegación inferior. La sesión de entrenamiento no lo usa: va a pantalla
 * completa para no ofrecer una salida accidental. Ver documento 05 §4.3. */
export const AppLayout = () => (
  <div className="app-shell">
    <div className="app-shell__content">
      <Outlet />
    </div>
    <BottomNav />
  </div>
);
