// All prices are in Indian Rupees (BR-07); storeConfig.currency is INR.
const inr = (decimals: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

const inr0 = inr(0);
const inr2 = inr(2);

/** "14 Dec 2026" from YYYY-MM-DD (a calendar day, shown as is). */
export const formatDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** ₹399 on cards; ₹508.00 in totals. FR-GLB-03 */
export const formatPrice = (value: number, withPaise = false) =>
  (withPaise ? inr2 : inr0).format(value);

/** "Mon, 21 Jul" */
export const formatShortDate = (date: Date) => {
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const day = date.getDate();
  const month = date.toLocaleDateString('en-GB', { month: 'short' });
  return `${weekday}, ${day} ${month}`;
};

/** Tentative delivery date: today + storeConfig.delivery.estimateDays. BR-02, FR-SHP-02 */
export const estimatedDeliveryDate = (estimateDays: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + estimateDays);
  return d;
};

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/** The day of an instant, in the browser's time zone, e.g. "14 Dec 2026". */
export const formatDateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' });

/** "1 item", "3 items". */
export const pluralize = (count: number, singular: string, plural = `${singular}s`) =>
  `${count} ${count === 1 ? singular : plural}`;

/** "23 h 41 m left" for the cancel window. FR-ORD-06 */
export const formatTimeLeft = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} m left` : `${m} m left`;
};
