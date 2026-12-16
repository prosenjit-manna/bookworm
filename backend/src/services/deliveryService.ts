// Tentative delivery date (T-5.5, BR-02, FR-PDP-04, FR-SHP-02). Not stored on the book:
// it is "today + delivery.estimateDays", with today taken in the store time zone so the
// date does not jump a day early or late around midnight. eBooks are available right after
// payment, so their date is today. Checkout copies the value to order_items (T-5.13).

import { storeConfig } from '../config/storeConfig.js';

/** Today's calendar date (YYYY-MM-DD) in the store time zone. */
export function storeToday(now: Date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: storeConfig.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Adds whole days to a YYYY-MM-DD date (calendar arithmetic, no time zone involved). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Delivery by" date for a book: today for eBooks, else today + delivery.estimateDays. */
export function estimatedDeliveryDate(isDigital: boolean, now: Date = new Date()): string {
  const today = storeToday(now);
  return isDigital ? today : addDays(today, storeConfig.delivery.estimateDays);
}
