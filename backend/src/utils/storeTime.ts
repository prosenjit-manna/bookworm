// Calendar dates in the store's time zone (store.config.json `timezone`), for admin forms
// that pick whole days (coupon validity, T-11.11).

import { storeConfig } from '../config/storeConfig.js';

/** Milliseconds the zone is ahead of UTC at this instant (IST: +5:30). */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return local - Math.floor(instant / 1000) * 1000;
}

/** 00:00 of a YYYY-MM-DD day in the store's time zone. */
export function startOfStoreDay(date: string, timeZone = storeConfig.timezone): Date {
  const [y, m, d] = date.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d);
  return new Date(utcMidnight - zoneOffset(utcMidnight, timeZone));
}

/** The last millisecond of a YYYY-MM-DD day in the store's time zone. */
export function endOfStoreDay(date: string, timeZone = storeConfig.timezone): Date {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return new Date(startOfStoreDay(next, timeZone).getTime() - 1);
}

/** The YYYY-MM-DD day an instant falls on in the store's time zone. */
export function storeDate(instant: Date, timeZone = storeConfig.timezone): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}
