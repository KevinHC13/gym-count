import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme/fonts.css';
// tokens.css define las variables y tailwind.css las lee con @theme. base.css no se
// importa aquí: entra desde tailwind.css dentro de la capa `components`, que es lo que
// deja convivir los estilos BEM con las utilidades. Ver el comentario allí.
import './ui/theme/tokens.css';
import './ui/theme/tailwind.css';
import { createContainer } from './app/container';
import { ContainerProvider } from './ui/app/ContainerProvider';
import { Router } from './ui/Router';

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró #root');

/**
 * Identidad local de desarrollo. En C25 la reemplaza `bootstrapIdentity`, que la lee del
 * `IdentityStore` y manda a `/login` si no hay ninguna. Hasta entonces la app corre
 * entera contra Dexie, sin cuenta y sin red.
 */
const DEV_IDENTITY = { userId: 'local', email: 'local@dispositivo' };

const container = await createContainer(DEV_IDENTITY);

// La semilla corre antes del primer render: la app nunca se ve con el catálogo vacío.
await container.usecases.applySeed();

createRoot(root).render(
  <StrictMode>
    <ContainerProvider container={container}>
      <Router />
    </ContainerProvider>
  </StrictMode>,
);
