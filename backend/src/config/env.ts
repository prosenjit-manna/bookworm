// Environment settings, read once at start-up and validated with zod.
// Values come from the real environment first, then from the repo-root .env
// (copy .env.example to .env). Invalid or missing values stop the process with a
// readable list of problems (no stack trace).

import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const ROOT_ENV_FILE = new URL('../../../.env', import.meta.url);

/** Adds values from the root .env file without overriding real environment variables. */
function loadRootEnvFile() {
  if (!existsSync(ROOT_ENV_FILE)) return;
  const values = parseEnv(readFileSync(ROOT_ENV_FILE, 'utf8'));
  for (const [key, value] of Object.entries(values)) {
    process.env[key] ??= value;
  }
}

/** Optional text setting: a missing or blank value becomes undefined. */
const optionalText = z
  .string()
  .optional()
  .transform((v) => v?.trim() || undefined);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    BACKEND_PORT: z.coerce.number().int().positive().default(4000),
    /**
     * Address browsers use to reach this API, used to build full image URLs for
     * /uploads (covers, writer photos). Default: http://localhost:BACKEND_PORT.
     */
    BACKEND_PUBLIC_URL: optionalText.pipe(z.url().optional()),
    POSTGRES_HOST: z.string().min(1).default('localhost'),
    POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
    POSTGRES_DB: z.string().min(1),
    POSTGRES_USER: z.string().min(1),
    POSTGRES_PASSWORD: z.string().min(1),
    JWT_SECRET: z.string().min(16, 'use at least 16 characters'),
    /** jsonwebtoken duration, e.g. 1d or 12h. */
    JWT_EXPIRES_IN: z.string().min(1).default('1d'),
    /** Comma-separated list of browser origins allowed to call the API. */
    CORS_ORIGIN: z
      .string()
      .default('http://localhost:5173')
      .transform((v) =>
        v
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
    /** Log every SQL statement (noisy; for debugging only). */
    DB_LOG_SQL: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    /** PayPal REST API: sandbox (api-m.sandbox.paypal.com) or live (api-m.paypal.com). */
    PAYPAL_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
    /** PayPal REST app credentials. Optional: PayPal stays off without them. Never log these. */
    PAYPAL_CLIENT_ID: optionalText,
    PAYPAL_CLIENT_SECRET: optionalText,
    /** ID of the webhook registered in the PayPal app, used to verify webhook signatures. */
    PAYPAL_WEBHOOK_ID: optionalText,
  })
  .refine((e) => e.NODE_ENV !== 'production' || !e.JWT_SECRET.startsWith('change-me'), {
    path: ['JWT_SECRET'],
    message: 'replace the example secret before running in production',
  })
  .refine((e) => !e.PAYPAL_CLIENT_ID === !e.PAYPAL_CLIENT_SECRET, {
    path: ['PAYPAL_CLIENT_SECRET'],
    message: 'set both PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET, or neither',
  })
  .transform((e) => ({
    ...e,
    BACKEND_PUBLIC_URL: (e.BACKEND_PUBLIC_URL ?? `http://localhost:${e.BACKEND_PORT}`).replace(
      /\/+$/,
      '',
    ),
  }));

export type Env = z.infer<typeof envSchema>;

function readEnv(): Env {
  loadRootEnvFile();
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid environment settings (see .env.example):\n${problems}`);
    process.exit(1);
  }
  return result.data;
}

export const env = readEnv();
