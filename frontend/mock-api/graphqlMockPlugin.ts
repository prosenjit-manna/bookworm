// Dev-only mock GraphQL API, served by the Vite dev server at /graphql.
//
// It executes the real contract (backend/src/graphql/schema.graphql) with
// generated values, so the Apollo Client set-up could be tested before the
// backend existed (T-2.5). A few fields are hand-written:
//   - login / logout / me use the dev users in shared/seed/seed-data.json; their
//     passwords come from .env (each user's passwordEnv, e.g. SEED_CUSTOMER_PASSWORD)
//   - storeConfig reads backend/src/config/store.config.json
//   - every field marked @auth fails with UNAUTHENTICATED without a token
// Since T-6.1 every page reads the API, so other data here is generated filler
// (shape checks only). Normal development uses the backend: GRAPHQL_MOCK=false.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { addMocksToSchema } from '@graphql-tools/mock';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { getDirective, MapperKind, mapSchema, type IResolvers } from '@graphql-tools/utils';
import type { GraphQLSchema } from 'graphql';
import type { Plugin } from 'vite';

// Load graphql with require: @graphql-tools uses the CommonJS build, and graphql refuses
// to mix a schema from one build with functions from the other ("another module or realm").
const require = createRequire(import.meta.url);
const { defaultFieldResolver, graphql, GraphQLError } =
  require('graphql') as typeof import('graphql');

/** A user as stored in seed-data.json: passwordEnv names the .env variable with the password. */
interface SeedFileUser {
  email: string;
  passwordEnv: string;
  role: string;
  firstName: string;
  lastName: string;
  phoneCode: string;
  phone: string;
}

interface SeedUser {
  email: string;
  password: string;
  role: string;
  firstName: string;
  lastName: string;
  phoneCode: string;
  phone: string;
}

/** backend/src/config/store.config.json (BRD §17.1). */
interface StoreConfigFile {
  currency: string;
  defaultCountry: string;
  defaultPhoneCode: string;
  tax: { ratePercent: number };
  delivery: { freeAbove: number; charge: number; estimateDays: number };
  giftPoints: { earnPer: number; pointValue: number; maxRedeemPercent: number };
  order: { cancelWindowHours: number };
  review: { maxLength: number };
  auth: { methods: string[]; allowRegistration: boolean };
  features: { storeAdmin: boolean; returns: boolean };
  payment: { skipPayment: boolean; gateways: { paypal: { enabled: boolean; currency: string } } };
}

interface MockContext {
  user: SeedUser | null;
}

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const TOKEN_PREFIX = 'mock.';
const tokenFor = (email: string) => TOKEN_PREFIX + Buffer.from(email).toString('base64url');
const emailFromToken = (token: string) =>
  token.startsWith(TOKEN_PREFIX)
    ? Buffer.from(token.slice(TOKEN_PREFIX.length), 'base64url').toString()
    : null;

const toUser = (u: SeedUser) => ({
  id: `user-${u.email}`,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  phoneCode: u.phoneCode,
  phone: u.phone,
  avatarUrl: null,
  role: { id: `role-${u.role}`, code: u.role.toUpperCase(), name: u.role },
  cartItemCount: 0,
  createdAt: new Date().toISOString(),
});

const money = (n: number) => n.toFixed(2);

/** Maps the config file to the public `StoreConfig` type (Decimal = string, enums upper case). */
const toStoreConfig = (c: StoreConfigFile) => ({
  currency: c.currency,
  defaultCountry: c.defaultCountry,
  defaultPhoneCode: c.defaultPhoneCode,
  taxRatePercent: money(c.tax.ratePercent),
  delivery: {
    freeAbove: money(c.delivery.freeAbove),
    charge: money(c.delivery.charge),
    estimateDays: c.delivery.estimateDays,
  },
  giftPoints: {
    earnPer: money(c.giftPoints.earnPer),
    pointValue: money(c.giftPoints.pointValue),
    maxRedeemPercent: c.giftPoints.maxRedeemPercent,
  },
  cancelWindowHours: c.order.cancelWindowHours,
  reviewMaxLength: c.review.maxLength,
  authMethods: c.auth.methods.map((m) => m.toUpperCase()),
  allowRegistration: c.auth.allowRegistration,
  features: c.features,
  skipPayment: c.payment.skipPayment,
  paymentGateways: c.payment.gateways,
});

const badInput = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const authPayload = (user: SeedUser) => ({
  token: tokenFor(user.email),
  expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
  user: toUser(user),
});

function buildSchema(users: SeedUser[], config: StoreConfigFile): GraphQLSchema {
  const findByEmail = (email: string) => users.find((u) => u.email === email.toLowerCase());

  const base = makeExecutableSchema({ typeDefs: read('../../backend/src/graphql/schema.graphql') });

  const resolvers: IResolvers<unknown, MockContext> = {
    Query: {
      health: () => ({ status: 'ok (mock)', database: false, time: new Date().toISOString() }),
      storeConfig: () => toStoreConfig(config),
      me: (_: unknown, __: unknown, ctx: MockContext) => (ctx.user ? toUser(ctx.user) : null),
    },
    Mutation: {
      login: (_: unknown, { input }: { input: { email: string; password: string } }) => {
        const user = findByEmail(input.email);
        if (user?.password !== input.password) throw badInput('Invalid e-mail or password.');
        return authPayload(user);
      },
      // Kept in memory until the dev server restarts.
      register: (_: unknown, { input }: { input: Omit<SeedUser, 'role'> }) => {
        if (!config.auth.allowRegistration) {
          throw new GraphQLError('Registration is turned off.', {
            extensions: { code: 'FEATURE_DISABLED' },
          });
        }
        if (findByEmail(input.email)) throw badInput('An account with this e-mail already exists.');
        const user: SeedUser = {
          ...input,
          email: input.email.toLowerCase(),
          lastName: input.lastName ?? '',
          phoneCode: input.phoneCode ?? config.defaultPhoneCode,
          phone: input.phone ?? '',
          role: 'customer',
        };
        users.push(user);
        return authPayload(user);
      },
      logout: () => true,
    },
  };

  const mocked = addMocksToSchema({
    schema: base,
    mocks: {
      DateTime: () => new Date().toISOString(),
      Date: () => new Date().toISOString().slice(0, 10),
      Decimal: () => '199.00',
    },
    resolvers,
  });

  // Enforce @auth like the real API will (FR-MEM-05).
  return mapSchema(mocked, {
    [MapperKind.OBJECT_FIELD]: (field) => {
      if (!getDirective(mocked, field, 'auth')?.[0]) return field;
      const resolve = field.resolve ?? defaultFieldResolver;
      return {
        ...field,
        resolve: (source, args, ctx: MockContext, info) => {
          if (!ctx.user) {
            throw new GraphQLError('You must be logged in.', {
              extensions: { code: 'UNAUTHENTICATED' },
            });
          }
          return resolve(source, args, ctx, info);
        },
      };
    },
  });
}

const readBody = (req: IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });

const send = (res: ServerResponse, status: number, payload: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
};

/** Seed users with their passwords filled in from env (a missing variable leaves that user unusable). */
const withPasswords = (users: SeedFileUser[], env: Record<string, string>): SeedUser[] =>
  users.map(({ passwordEnv, ...u }) => ({ ...u, password: env[passwordEnv] ?? '' }));

/** @param env values from the repo-root .env (vite loadEnv), for the seed users' passwords. */
export function graphqlMockPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'bookworm-graphql-mock',
    apply: 'serve',
    configureServer(server) {
      const seed = JSON.parse(read('../../shared/seed/seed-data.json')) as {
        users: SeedFileUser[];
      };
      const users = withPasswords(seed.users, env);
      const missing = [...new Set(seed.users.map((u) => u.passwordEnv))].filter((k) => !env[k]);
      if (missing.length) {
        server.config.logger.warn(
          `  ➜  Mock API: ${missing.join(', ')} not set in .env, so those seed users cannot log in`,
        );
      }
      const config = JSON.parse(
        read('../../backend/src/config/store.config.json'),
      ) as StoreConfigFile;
      const schema = buildSchema(users, config);
      server.config.logger.info('  ➜  Mock GraphQL API: /graphql (GRAPHQL_MOCK=false to disable)');

      server.middlewares.use('/graphql', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
        try {
          const { query, variables, operationName } = JSON.parse(await readBody(req));
          const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
          const email = emailFromToken(token);
          const user = email ? (users.find((u) => u.email === email) ?? null) : null;
          const result = await graphql({
            schema,
            source: query,
            variableValues: variables,
            operationName,
            contextValue: { user } satisfies MockContext,
          });
          send(res, 200, result);
        } catch (error) {
          send(res, 400, { errors: [{ message: (error as Error).message }] });
        }
      });
    },
  };
}
