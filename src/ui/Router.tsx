import { createBrowserRouter, RouterProvider } from 'react-router';
import { UpdatePrompt } from './components/UpdatePrompt';
import { TokensPage } from './routes/dev/TokensPage';

const Placeholder = ({ name }: { name: string }) => (
  <main style={{ padding: 'var(--gutter)' }}>
    <h1 className="num" style={{ fontSize: 24, margin: 0 }}>
      {name}
    </h1>
  </main>
);

const router = createBrowserRouter([
  { path: '/', element: <Placeholder name="Hoy" /> },
  { path: '/dev/tokens', element: <TokensPage /> },
]);

export const Router = () => (
  <>
    <RouterProvider router={router} />
    <UpdatePrompt />
  </>
);
