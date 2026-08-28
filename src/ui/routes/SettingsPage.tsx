import { useContainer } from '../app/useContainer';
import { Screen } from '../components/Screen';

export const SettingsPage = () => {
  const { identity } = useContainer();
  return (
    <Screen title="Ajustes">
      <p className="unit">{identity.email}</p>
    </Screen>
  );
};
