import { createContext } from 'react';
import type { Container } from '@/app/container';

/** La interfaz recibe el contenedor por contexto. Nunca importa Dexie ni Supabase: lo
 * que ve son casos de uso y puertos. Ver documento 02 §11. */
export const ContainerContext = createContext<Container | null>(null);
