import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { routes } from '../../utils/routes';
import { Spinner } from '../ui/Spinner';

interface RequireAuthProps {
  children: ReactNode;
}

/** Sends guests to the login page and back here afterwards. BR-04 */
export function RequireAuth({ children }: Readonly<RequireAuthProps>) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex justify-center px-4 py-16 text-fg-secondary">
        <Spinner size={24} label="Checking your session" />
      </div>
    );
  }
  if (status === 'guest') {
    return (
      <Navigate to={routes.login} replace state={{ from: location.pathname + location.search }} />
    );
  }
  return children;
}
