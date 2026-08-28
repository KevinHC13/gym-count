import { useParams } from 'react-router';
import { Screen } from '../components/Screen';

export const RoutineDetailPage = () => {
  const { id } = useParams();
  return <Screen title="Rutina">{id}</Screen>;
};
