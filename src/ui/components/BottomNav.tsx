import { NavLink } from 'react-router';
import { CalendarDays, Dumbbell, ListChecks, TrendingUp } from 'lucide-react';

const TABS = [
  { to: '/', label: 'Hoy', Icon: CalendarDays },
  { to: '/routines', label: 'Rutinas', Icon: ListChecks },
  { to: '/progress', label: 'Progreso', Icon: TrendingUp },
  { to: '/exercises', label: 'Ejercicios', Icon: Dumbbell },
] as const;

/**
 * Cuatro pestañas, pulgar abajo. Ajustes no es pestaña: se entra desde Hoy, porque no
 * es un destino de uso frecuente y una quinta pestaña angosta el área táctil.
 */
export const BottomNav = () => (
  <nav className="bottom-nav" aria-label="Secciones">
    {TABS.map(({ to, label, Icon }) => (
      <NavLink
        key={to}
        to={to}
        end={to === '/'}
        className={({ isActive }) => `bottom-nav__tab${isActive ? ' is-active' : ''}`}
      >
        <Icon size={22} aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
    ))}
  </nav>
);
