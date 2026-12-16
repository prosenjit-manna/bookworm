import { Link } from 'react-router';
import { routes } from '../../utils/routes';

/**
 * Shown instead of the store screens while store.config.json `features.storeAdmin` is off
 * (BRD Q-02, FR-ADM-17): the API refuses every store call then.
 */
export function StoreAdminOffNotice() {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 border-l-4 border-interactive bg-layer px-4 py-4 text-body text-fg"
    >
      <p className="font-semibold">Store administration is turned off.</p>
      <p>
        Stores, catalogs and policies come from the seed data while the{' '}
        <code className="font-mono">features.storeAdmin</code> setting is off. To manage them here,
        set it to <code className="font-mono">true</code> in{' '}
        <code className="break-all font-mono">backend/src/config/store.config.json</code> and
        restart the backend.
      </p>
      <p>
        <Link
          to={routes.adminSection('settings')}
          className="text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
        >
          See every setting
        </Link>
      </p>
    </div>
  );
}
