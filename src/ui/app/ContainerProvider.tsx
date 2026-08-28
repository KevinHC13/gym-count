import type { ReactNode } from 'react';
import type { Container } from '@/app/container';
import { ContainerContext } from './containerContext';

export const ContainerProvider = ({
  container,
  children,
}: {
  container: Container;
  children: ReactNode;
}) => <ContainerContext value={container}>{children}</ContainerContext>;
