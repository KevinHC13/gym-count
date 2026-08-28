import { use } from 'react';
import type { Container, UseCases } from '@/app/container';
import { ContainerContext } from './containerContext';

export function useContainer(): Container {
  const container = use(ContainerContext);
  if (!container) throw new Error('Falta ContainerProvider por encima de este componente');
  return container;
}

export const useUseCases = (): UseCases => useContainer().usecases;
