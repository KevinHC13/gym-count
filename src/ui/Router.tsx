import { createBrowserRouter, RouterProvider } from 'react-router';
import { UpdatePrompt } from './components/UpdatePrompt';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export const Router = () => (
  <>
    <RouterProvider router={router} />
    <UpdatePrompt />
  </>
);
