import type { OrderStatus } from '../../types';
import { orderStatusLabel } from '../../utils/orders';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

// The colour is in the dot only; the text stays `text-fg` so it meets contrast in both
// themes, and the label always says the status (colour is never the only cue, NFR-01).
export const badgeDotClass: Record<BadgeTone, string> = {
  neutral: 'bg-fg-placeholder',
  info: 'bg-interactive',
  success: 'bg-success',
  warning: 'bg-rating',
  danger: 'bg-error',
};

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

/** Small pill with a coloured dot: order status, Active / Inactive, low stock, etc. */
export function StatusBadge({
  label,
  tone = 'neutral',
  className = '',
}: Readonly<StatusBadgeProps>) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-2 rounded-full border border-line-strong px-2 text-label whitespace-nowrap text-fg ${className}`}
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${badgeDotClass[tone]}`} />
      {label}
    </span>
  );
}

export const orderStatusTone: Record<OrderStatus, BadgeTone> = {
  pending_payment: 'warning',
  payment_failed: 'danger',
  confirmed: 'info',
  shipped: 'info',
  delivered: 'success',
  cancelled: 'neutral',
  returned: 'neutral',
  refunded: 'neutral',
};

/** Order status with the same wording customers see on My Orders. */
export function OrderStatusBadge({ status }: Readonly<{ status: OrderStatus }>) {
  return <StatusBadge label={orderStatusLabel[status]} tone={orderStatusTone[status]} />;
}

/** Active / Inactive for books, writers, categories, coupons and customers (BR-10). */
export function ActiveBadge({ active }: Readonly<{ active: boolean }>) {
  return (
    <StatusBadge label={active ? 'Active' : 'Inactive'} tone={active ? 'success' : 'neutral'} />
  );
}
