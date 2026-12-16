import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { routes } from '../../utils/routes';
import { Spinner } from '../ui/Spinner';
import { AdminNotAllowed } from '../admin/AdminNotAllowed';

/**
 * Gate for /admin/* (FR-ADM-01): guests go to Login and come back here afterwards;
 * signed-in customers see "not allowed". The backend checks the role on every admin call
 * as well, so this only spares non-admins a screen they cannot use.
 */
export function RequireAdmin() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-fg-secondary">
        <Spinner size={24} label="Checking your session" />
      </div>
    );
  }
  if (status === 'guest' || !user) {
    return (
      <Navigate to={routes.login} replace state={{ from: location.pathname + location.search }} />
    );
  }
  if (user.role.code !== 'ADMIN') return <AdminNotAllowed />;
  return <Outlet />;
}
