import { Link, useParams } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { useContainer } from '../app/useContainer';
import { useWatch } from '../hooks/useWatch';

/** Pantalla completa, sin navegación inferior: salir de aquí no termina la sesión, pero
 * tampoco se ofrece una salida accidental. Ver documento 05 §4.3. */
export const SessionPage = () => {
  const { id } = useParams();
  const { store } = useContainer();
  const active = useWatch(() => store.workouts.watchActive(), null, [store]);

  return (
    <main className="session">
      <header className="session__header">
        <Link to="/" aria-label="Volver a Hoy" className="icon-link">
          <ChevronLeft size={22} aria-hidden="true" />
        </Link>
        <h1 className="session__title num">{active?.header.routineName ?? 'Sesión libre'}</h1>
      </header>
      <p className="unit">{id}</p>
    </main>
  );
};
