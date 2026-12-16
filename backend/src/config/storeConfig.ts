// Store settings (BRD §17, §17.1) loaded from store.config.json and validated at
// start-up (T-4.9). This is the ONLY source for tax, delivery, gift-point,
// cancel-window, review-length, auth and payment-gateway values: services must
// read them from here, never hard-code them. An invalid file stops the server.
// Gateway secrets are not here: they come from the environment (config/env.ts).

import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { env } from './env.js';

// Same relative path from src/config (tsx) and dist/config (build), so no copy step.
const CONFIG_FILE = new URL('../../src/config/store.config.json', import.meta.url);

const money = z.number().nonnegative().multipleOf(0.01);

const isTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const storeConfigSchema = z
  .object({
    currency: z.literal('INR'),
    defaultCountry: z.string().min(1),
    defaultPhoneCode: z.string().regex(/^\+\d{1,4}$/, 'must look like +91'),
    /** Store time zone: "this month" (Bestsellers) and "today" (delivery dates). */
    timezone: z.string().refine(isTimeZone, 'must be an IANA time zone, e.g. Asia/Kolkata'),
    tax: z.strictObject({ ratePercent: z.number().min(0).max(100) }),
    delivery: z.strictObject({
      freeAbove: money,
      charge: money,
      estimateDays: z.number().int().min(0).max(60),
    }),
    giftPoints: z.strictObject({
      earnPer: money.positive(),
      pointValue: money.positive(),
      maxRedeemPercent: z.number().int().min(0).max(100),
    }),
    order: z.strictObject({
      cancelWindowHours: z
        .number()
        .int()
        .min(0)
        .max(24 * 30),
    }),
    review: z.strictObject({ maxLength: z.number().int().min(1).max(500) }),
    /** Admin Inventory (FR-ADM-09): physical books with this many copies or fewer are "low stock". */
    inventory: z.strictObject({ lowStockThreshold: z.number().int().min(0).max(100_000) }),
    auth: z.strictObject({
      methods: z.array(z.enum(['email_password'])).min(1),
      allowRegistration: z.boolean(),
    }),
    features: z.strictObject({ storeAdmin: z.boolean(), returns: z.boolean() }),
    /** Online payment gateways (FR-PAY-02..04). Pay Now stays disabled while none is on. */
    payment: z.strictObject({
      /**
       * Temporary (T-5.21): Pay Now confirms the order without a gateway and saves a
       * `skipped` payment. Turn off when PayPal is built (T-5.14, optional).
       */
      skipPayment: z.boolean(),
      gateways: z.strictObject({
        /** PayPal (T-5.14). Charges in INR, the store currency (T-5.14.2), so no rate. */
        paypal: z.strictObject({ enabled: z.boolean(), currency: z.literal('INR') }),
      }),
    }),
  })
  .strict()
  .refine((c) => !(c.payment.skipPayment && c.payment.gateways.paypal.enabled), {
    path: ['payment', 'skipPayment'],
    message: 'turn skipPayment off when a payment gateway is enabled',
  })
  .refine((c) => !c.payment.gateways.paypal.enabled || !!env.PAYPAL_CLIENT_ID, {
    path: ['payment', 'gateways', 'paypal', 'enabled'],
    message:
      'PayPal is on, but PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are not set (see .env.example)',
  });

export type StoreConfig = Readonly<z.infer<typeof storeConfigSchema>>;

function loadStoreConfig(): StoreConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'));
  } catch (error) {
    console.error(`Cannot read ${CONFIG_FILE.pathname}: ${(error as Error).message}`);
    process.exit(1);
  }
  const result = storeConfigSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid store config in ${CONFIG_FILE.pathname}:\n${problems}`);
    process.exit(1);
  }
  if (result.data.payment.skipPayment)
    console.warn('Store config: payment.skipPayment is on – orders are confirmed without payment.');
  return Object.freeze(result.data);
}

export const storeConfig = loadStoreConfig();
