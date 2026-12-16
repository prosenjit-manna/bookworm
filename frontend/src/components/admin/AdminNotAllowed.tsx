import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { routes } from '../../utils/routes';
import { StatusScreen } from '../ui/StatusScreen';

/** Shown to signed-in users without the Admin role who open /admin (FR-ADM-01). */
export function AdminNotAllowed() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const switchUser = async () => {
    await logout();
    void navigate(routes.login, { replace: true, state: { from: routes.admin } });
  };

  return (
    <StatusScreen
      title="You don’t have access to the Admin Console."
      actions={
        <div className="flex flex-wrap items-center gap-6">
          <Link
            to={routes.home}
            className="inline-flex min-h-12 items-center bg-primary px-4 text-body text-fg-on-primary hover:bg-primary-hover"
          >
            Back to the shop
          </Link>
          <button
            type="button"
            onClick={() => void switchUser()}
            className="text-body text-link underline hover:text-link-hover"
          >
            Log in as an admin
          </button>
        </div>
      }
    >
      <p>
        {user ? `You are signed in as ${user.email}. ` : ''}The Admin Console is only for store
        admins.
      </p>
    </StatusScreen>
  );
}
