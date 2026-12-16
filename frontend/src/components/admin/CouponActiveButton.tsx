import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { ADMIN_SET_COUPON_ACTIVE_MUTATION } from '../../graphql/operations/adminCoupons';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { ConfirmDialog } from './ConfirmDialog';

interface CouponActiveButtonProps {
  coupon: { id: string; code: string; isActive: boolean };
  /** `link`: a small text button for table rows; `button`: a full button for page headers. */
  look?: 'link' | 'button';
}

/**
 * Deactivate or activate a coupon (T-11.11, FR-ADM-12, BR-10). Coupons are never deleted.
 * Deactivating asks first: customers can no longer apply it and carts that have it lose the
 * discount, so checkout refuses it; past orders keep their discount. Activating is at once.
 */
export function CouponActiveButton({ coupon, look = 'link' }: Readonly<CouponActiveButtonProps>) {
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [setActive, { loading }] = useMutation(ADMIN_SET_COUPON_ACTIVE_MUTATION, {
    // The list's status filter may no longer match: reload it.
    update: (cache) => {
      cache.evict({ id: 'ROOT_QUERY', fieldName: 'adminCoupons' });
      cache.gc();
    },
  });

  const change = async (active: boolean) => {
    setError(undefined);
    try {
      await setActive({ variables: { id: coupon.id, active } });
      setConfirming(false);
      showToast({
        message: active
          ? `${coupon.code} is active again.`
          : `${coupon.code} is deactivated. Checkout refuses it from now on.`,
      });
    } catch (e) {
      const message = apiErrorMessage(e, 'The coupon could not be changed. Please try again.');
      if (confirming) setError(message);
      else showToast({ tone: 'error', message });
    }
  };

  const onClick = () => {
    if (coupon.isActive) {
      setError(undefined);
      setConfirming(true);
    } else void change(true);
  };

  return (
    <>
      {look === 'button' ? (
        <Button
          variant={coupon.isActive ? 'danger' : 'primary'}
          loading={loading && !confirming}
          onClick={onClick}
        >
          {coupon.isActive ? 'Deactivate coupon' : 'Activate coupon'}
        </Button>
      ) : (
        <button
          type="button"
          onClick={onClick}
          disabled={loading}
          className="text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
        >
          {coupon.isActive ? 'Deactivate' : 'Activate'}
          <span className="sr-only"> {coupon.code}</span>
        </button>
      )}
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="Deactivate this coupon?"
        message={
          <>
            <span className="block font-semibold text-fg">{coupon.code}</span>
            Customers can no longer apply it, and carts that have it lose the discount, so checkout
            refuses it. Past orders keep their discount. You can activate it again at any time.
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
