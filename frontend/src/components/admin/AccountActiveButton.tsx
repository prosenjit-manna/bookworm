import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import {
  ADMIN_SET_USER_ACTIVE_MUTATION,
  accountName,
  type AdminAccount,
} from '../../graphql/operations/adminCustomers';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountActiveButtonProps {
  account: Pick<AdminAccount, 'id' | 'firstName' | 'lastName' | 'email' | 'isActive'>;
  /** `link`: a small text button for table rows; `button`: a full button for page headers. */
  look?: 'link' | 'button';
}

/**
 * Deactivate or reactivate an account (T-11.13, FR-ADM-13). Deactivating asks first: the
 * person is signed out at once and cannot log in; orders, addresses and points stay.
 * Reactivating is at once. Your own account shows no button (the API refuses it too).
 */
export function AccountActiveButton({
  account,
  look = 'link',
}: Readonly<AccountActiveButtonProps>) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [setActive, { loading }] = useMutation(ADMIN_SET_USER_ACTIVE_MUTATION, {
    // The list's status filter and the dashboard may no longer match: reload them.
    update: (cache) => {
      cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCustomers' });
      cache.gc();
    },
  });
  const name = accountName(account);

  if (user?.id === account.id) {
    return <span className="text-label whitespace-nowrap text-fg-secondary">Your account</span>;
  }

  const change = async (active: boolean) => {
    setError(undefined);
    try {
      await setActive({ variables: { id: account.id, active } });
      setConfirming(false);
      showToast({
        message: active
          ? `${name} can log in again.`
          : `${name} is deactivated and signed out. They cannot log in until you reactivate the account.`,
      });
    } catch (e) {
      const message = apiErrorMessage(e, 'The account could not be changed. Please try again.');
      if (confirming) setError(message);
      else showToast({ tone: 'error', message });
    }
  };

  const onClick = () => {
    if (account.isActive) {
      setError(undefined);
      setConfirming(true);
    } else void change(true);
  };

  return (
    <>
      {look === 'button' ? (
        <Button
          variant={account.isActive ? 'danger' : 'primary'}
          loading={loading && !confirming}
          onClick={onClick}
        >
          {account.isActive ? 'Deactivate account' : 'Reactivate account'}
        </Button>
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={loading}
          className="text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
        >
          {account.isActive ? 'Deactivate' : 'Reactivate'}
          <span className="sr-only"> {name}</span>
        </button>
      )}
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="Deactivate this account?"
        message={
          <>
            <span className="block font-semibold text-fg">
              {name} ({account.email})
            </span>
            They are signed out at once and cannot log in. Their orders, addresses and gift points
            stay. You can reactivate the account at any time.
          </>
        }
        confirmLabel="Deactivate"
        cancelLabel="Keep active"
        busy={loading}
        error={error}
        onConfirm={() => void change(false)}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
