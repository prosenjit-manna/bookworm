import { useQuery } from '@apollo/client/react';
import type { ReactNode } from 'react';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_STORE_SETTINGS_QUERY,
  type AdminStoreSettings,
} from '../../graphql/operations/adminSettings';
import { formatPrice, pluralize } from '../../utils/format';

interface Setting {
  label: string;
  value: ReactNode;
  /** Where it is in store.config.json, e.g. `tax.ratePercent`. */
  configKey: string;
  /** What it does in the shop. */
  purpose: string;
}

interface SettingGroup {
  id: string;
  title: string;
  settings: Setting[];
}

const onOff = (on: boolean, onLabel = 'On', offLabel = 'Off') => (
  <StatusBadge label={on ? onLabel : offLabel} tone={on ? 'success' : 'neutral'} />
);

const authLabels: Record<string, string> = { EMAIL_PASSWORD: 'E-mail and password' };

/** The groups shown, in the order of BRD §17.1. */
function settingGroups(s: AdminStoreSettings): SettingGroup[] {
  const c = s.store;
  const paypal = c.paymentGateways.paypal;
  return [
    {
      id: 'store',
      title: 'Store',
      settings: [
        {
          label: 'Currency',
          value: c.currency,
          configKey: 'currency',
          purpose: 'Every price is shown and charged in this currency.',
        },
        {
          label: 'Country and phone code',
          value: `${c.defaultCountry} (${c.defaultPhoneCode})`,
          configKey: 'defaultCountry, defaultPhoneCode',
          purpose: 'Filled in on new addresses and phone numbers.',
        },
        {
          label: 'Time zone',
          value: s.timezone,
          configKey: 'timezone',
          purpose: 'Decides what “today” and “this month” are in reports and date filters.',
        },
      ],
    },
    {
      id: 'tax',
      title: 'Tax',
      settings: [
        {
          label: 'Tax rate',
          value: `${Number(c.taxRatePercent)}%`,
          configKey: 'tax.ratePercent',
          purpose: 'Charged on the subtotal, before any discount.',
        },
      ],
    },
    {
      id: 'delivery',
      title: 'Delivery',
      settings: [
        {
          label: 'Free delivery above',
          value: formatPrice(Number(c.delivery.freeAbove)),
          configKey: 'delivery.freeAbove',
          purpose: 'Orders with a subtotal above this ship free.',
        },
        {
          label: 'Delivery charge',
          value: formatPrice(Number(c.delivery.charge)),
          configKey: 'delivery.charge',
          purpose: 'Charged on smaller orders.',
        },
        {
          label: 'Delivery estimate',
          value: pluralize(c.delivery.estimateDays, 'day'),
          configKey: 'delivery.estimateDays',
          purpose: 'The expected delivery date shown at checkout and on orders.',
        },
      ],
    },
    {
      id: 'gift-points',
      title: 'Gift points',
      settings: [
        {
          label: 'Points earned',
          value: `1 point for every ${formatPrice(Number(c.giftPoints.earnPer))} paid`,
          configKey: 'giftPoints.earnPer',
          purpose: 'Points are added when an order is paid; the order total is used.',
        },
        {
          label: 'Point value',
          value: `1 point = ${formatPrice(Number(c.giftPoints.pointValue), true)}`,
          configKey: 'giftPoints.pointValue',
          purpose: 'What one point takes off an order.',
        },
        {
          label: 'Most of an order paid with points',
          value: `${c.giftPoints.maxRedeemPercent}%`,
          configKey: 'giftPoints.maxRedeemPercent',
          purpose: 'Points can pay for at most this share of the order total before points.',
        },
      ],
    },
    {
      id: 'orders',
      title: 'Orders and reviews',
      settings: [
        {
          label: 'Cancel window',
          value: pluralize(c.cancelWindowHours, 'hour'),
          configKey: 'order.cancelWindowHours',
          purpose: 'Customers can cancel an order for this long after placing it, until it ships.',
        },
        {
          label: 'Review length',
          value: `${c.reviewMaxLength} characters`,
          configKey: 'review.maxLength',
          purpose: 'The longest comment a customer can write in a review.',
        },
        {
          label: 'Low-stock threshold',
          value: pluralize(s.lowStockThreshold, 'copy', 'copies'),
          configKey: 'inventory.lowStockThreshold',
          purpose: 'Books with this many copies or fewer count as low stock in Inventory.',
        },
      ],
    },
    {
      id: 'payment',
      title: 'Payment',
      settings: [
        {
          label: 'Payment mode',
          value: c.skipPayment
            ? 'Skip payment: orders are confirmed without a gateway'
            : paypal.enabled
              ? 'PayPal'
              : 'No payment method is turned on',
          configKey: 'payment.skipPayment',
          purpose: 'Temporary: while on, Pay Now confirms the order and records it as skipped.',
        },
        {
          label: 'PayPal',
          value: (
            <span className="flex flex-wrap items-center gap-2">
              {onOff(paypal.enabled)}
              <span>charged in {paypal.currency}</span>
            </span>
          ),
          configKey: 'payment.gateways.paypal',
          purpose: 'Its keys come from the backend’s environment, never from this file.',
        },
      ],
    },
    {
      id: 'features',
      title: 'Sign-in and features',
      settings: [
        {
          label: 'Sign-in methods',
          value: c.authMethods.map((m) => authLabels[m] ?? m).join(', '),
          configKey: 'auth.methods',
          purpose: 'How customers log in.',
        },
        {
          label: 'Registration',
          value: onOff(c.allowRegistration, 'Open', 'Closed'),
          configKey: 'auth.allowRegistration',
          purpose: 'Whether new customers can create an account.',
        },
        {
          label: 'Store admin role',
          value: onOff(c.features.storeAdmin),
          configKey: 'features.storeAdmin',
          purpose: 'A second admin role with fewer rights (not built yet).',
        },
        {
          label: 'Returns',
          value: onOff(c.features.returns),
          configKey: 'features.returns',
          purpose: 'Whether customers can ask to return a delivered order (not built yet).',
        },
      ],
    },
  ];
}

/**
 * Store settings, read-only (T-11.14, FR-ADM-14, BRD §17.1): what the backend reads from its
 * config file. They are changed in that file, not here.
 */
export function AdminSettingsPage() {
  const { data, error, refetch } = useQuery(ADMIN_STORE_SETTINGS_QUERY, {
    fetchPolicy: 'cache-and-network',
  });

  const header = (
    <AdminPageHeader
      title="Settings"
      description="The rules the shop runs by: tax, delivery, gift points, orders, payment and features."
    />
  );
  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryFallback label="the settings" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const settings = data.adminStoreSettings;
  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="flex flex-col gap-1 border-l-4 border-interactive bg-layer px-4 py-3 text-body text-fg">
        <p className="font-semibold">These settings are read-only here.</p>
        <p>
          They are changed in <code className="break-all font-mono">{settings.configFile}</code> on
          the server. Edit the file, then restart the backend for the change to apply.
        </p>
      </div>

      {settingGroups(settings).map((group) => (
        <section
          key={group.id}
          aria-labelledby={`settings-${group.id}`}
          className="flex flex-col gap-4 bg-layer p-4"
        >
          <h2 id={`settings-${group.id}`} className="text-heading text-fg">
            {group.title}
          </h2>
          <dl className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
            {group.settings.map((s) => (
              <div key={s.configKey} className="flex min-w-0 flex-col gap-1">
                <dt className="text-label text-fg-secondary">{s.label}</dt>
                <dd className="text-body-lg break-words text-fg">{s.value}</dd>
                <dd className="text-label text-fg-secondary">{s.purpose}</dd>
                <dd className="text-label text-fg-secondary">
                  <code className="break-all font-mono">{s.configKey}</code>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
