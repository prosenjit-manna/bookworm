import { useState, type SubmitEvent } from 'react';
import { useCart } from '../../hooks/useCart';
import { formatPrice, pluralize } from '../../utils/format';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { PaymentIcon } from '../ui/icons';

interface PriceSummaryPanelProps {
  onPay: () => void;
  /** The order is being placed: Pay Now is disabled. */
  paying?: boolean;
}

interface RowProps {
  label: string;
  value: string;
  strong?: boolean;
}

const Row = ({ label, value, strong = false }: Readonly<RowProps>) => (
  <div className={`flex justify-between gap-4 text-body text-fg ${strong ? 'font-semibold' : ''}`}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

/**
 * Grand Total panel: price, tax, delivery, coupon, gift points, total, Pay Now.
 * FR-CHK-03, FR-CHK-04, FR-ORD-08, FR-ORD-09, FR-SHP-01
 */
export function PriceSummaryPanel({ onPay, paying = false }: Readonly<PriceSummaryPanelProps>) {
  const { pricing, applyCoupon, removeCoupon, usePoints, setUsePoints, pointsBalance } = useCart();
  const [code, setCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [pointsError, setPointsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitCoupon = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    const error = await applyCoupon(code);
    setBusy(false);
    setCouponError(error);
    if (!error) setCode('');
  };

  const togglePoints = async (on: boolean) => {
    setBusy(true);
    setPointsError(await setUsePoints(on));
    setBusy(false);
  };

  return (
    <section aria-labelledby="total-heading" className="flex gap-6 bg-layer p-6">
      <img
        src="/images/checkout-illustration.jpg"
        alt=""
        className="hidden w-44 shrink-0 object-cover 2xl:block"
      />
      <div className="flex flex-1 flex-col gap-4">
        <h2 id="total-heading" className="text-heading text-fg">
          Grand Total
        </h2>
        <dl className="flex flex-col gap-3">
          <Row
            label={`Price (${pluralize(pricing.itemCount, 'item')})`}
            value={formatPrice(pricing.subtotal, true)}
          />
          <Row
            label={`Tax (${pricing.taxRatePercent}%)`}
            value={formatPrice(pricing.taxAmount, true)}
          />
          <Row
            label="Delivery Charges"
            value={
              pricing.deliveryCharge === 0 ? 'Free' : formatPrice(pricing.deliveryCharge, true)
            }
          />
        </dl>

        <hr className="border-line" />

        {pricing.couponCode ? (
          <div className="flex items-center justify-between text-body">
            <span className="text-fg">
              Coupon <span className="font-semibold">{pricing.couponCode}</span> applied
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void removeCoupon()}
              className="text-link underline hover:text-link-hover"
            >
              Remove
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void submitCoupon(e)} className="flex flex-col gap-1">
            <div className="flex">
              <label htmlFor="coupon" className="sr-only">
                Coupon code
              </label>
              <input
                id="coupon"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Apply Coupon"
                aria-invalid={couponError ? true : undefined}
                aria-describedby={couponError ? 'coupon-error' : undefined}
                className="h-10 min-w-0 flex-1 border-b border-line-strong bg-transparent px-4 text-body text-fg uppercase outline-none placeholder:normal-case placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-10 bg-primary px-6 text-body text-fg-on-primary hover:bg-primary-hover"
              >
                Apply
              </button>
            </div>
            {couponError && (
              <p id="coupon-error" className="text-label text-error">
                {couponError}
              </p>
            )}
          </form>
        )}

        <dl className="flex flex-col gap-3">
          <Row label="Discount" value={formatPrice(pricing.discountAmount)} />
          {pointsBalance > 0 && (
            <div className="flex items-center justify-between gap-4 text-body text-fg">
              <Checkbox
                label={`Redeem gift points (${pointsBalance} available)`}
                checked={usePoints}
                disabled={busy}
                onChange={(e) => void togglePoints(e.target.checked)}
              />
              <span>−{formatPrice(pricing.pointsValue)}</span>
            </div>
          )}
          {pointsError && <p className="text-label text-error">{pointsError}</p>}
        </dl>

        <hr className="border-line" />

        <dl>
          <Row label="Total Amount" value={formatPrice(pricing.totalAmount, true)} strong />
        </dl>
        {pricing.pointsToEarn > 0 && (
          <p className="text-label text-fg-secondary">
            You will earn {pluralize(pricing.pointsToEarn, 'gift point')}.
          </p>
        )}

        <div className="flex justify-end">
          <Button
            onClick={onPay}
            disabled={pricing.itemCount === 0 || paying}
            icon={<PaymentIcon size={16} />}
            className="w-36"
          >
            Pay Now
          </Button>
        </div>
      </div>
    </section>
  );
}
