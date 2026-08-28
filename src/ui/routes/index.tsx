import type { RouteObject } from 'react-router';
import { AppLayout } from '../components/AppLayout';
import { ComponentsPage } from './dev/ComponentsPage';
import { TokensPage } from './dev/TokensPage';
import { ExerciseProgressPage } from './ExerciseProgressPage';
import { ExercisesPage } from './ExercisesPage';
import { ProgressPage } from './ProgressPage';
import { RoutineDetailPage } from './RoutineDetailPage';
import { RoutinesPage } from './RoutinesPage';
import { SessionPage } from './SessionPage';
import { SettingsPage } from './SettingsPage';
import { WorkoutDetailPage } from './WorkoutDetailPage';
import { TodayPage } from './TodayPage';

/** Las rutas del documento 05 §4. Se exportan como dato para poder montarlas sobre un
 * router en memoria en los tests. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <TodayPage /> },
      { path: '/routines', element: <RoutinesPage /> },
      { path: '/routines/:id', element: <RoutineDetailPage /> },
      { path: '/progress', element: <ProgressPage /> },
      { path: '/progress/:exerciseId', element: <ExerciseProgressPage /> },
      { path: '/workouts/:id', element: <WorkoutDetailPage /> },
      { path: '/exercises', element: <ExercisesPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/dev/tokens', element: <TokensPage /> },
      { path: '/dev/components', element: <ComponentsPage /> },
    ],
  },
  // Fuera del cascarón: pantalla completa.
  { path: '/session/:id', element: <SessionPage /> },
];
