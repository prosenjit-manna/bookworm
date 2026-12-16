// Error codes the API sends in `extensions.code` (schema header, T-4.7).
// Resolvers throw appError(); anything else is masked as INTERNAL_SERVER_ERROR
// so clients never see stack traces or SQL.

import { unwrapResolverError } from '@apollo/server/errors';
import { GraphQLError, type GraphQLFormattedError } from 'graphql';
import { logger } from '../utils/logger.js';

export const APP_ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'BAD_USER_INPUT',
  'NOT_FOUND',
  'OUT_OF_STOCK',
  'COUPON_INVALID',
  'POINTS_LIMIT_EXCEEDED',
  'CART_EMPTY',
  'CANCEL_WINDOW_EXPIRED',
  'ORDER_NOT_PAYABLE',
  'PAYMENT_FAILED',
  'FEATURE_DISABLED',
  /** Fulfilment step that is not the next one, or on a cancelled order (BR-09, T-11.4). */
  'ORDER_STATUS_INVALID',
  /** Delete refused: books still use this writer or publisher (BR-10, T-11.9). */
  'IN_USE',
  /** Field is in the schema but its resolver is not built yet (removed after Phase 5). */
  'NOT_IMPLEMENTED',
] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/** Codes Apollo Server itself uses for bad requests (syntax, unknown fields, wrong types). */
const REQUEST_ERROR_CODES = [
  'GRAPHQL_PARSE_FAILED',
  'GRAPHQL_VALIDATION_FAILED',
  'BAD_REQUEST',
  'PERSISTED_QUERY_NOT_FOUND',
  'PERSISTED_QUERY_NOT_SUPPORTED',
  'OPERATION_RESOLUTION_FAILURE',
];

const passThrough = new Set<string>([...APP_ERROR_CODES, ...REQUEST_ERROR_CODES]);

/** A typed error for clients: `extensions.code` plus optional details (e.g. field errors). */
export function appError(
  code: AppErrorCode,
  message: string,
  details: Record<string, unknown> = {},
) {
  return new GraphQLError(message, { extensions: { code, ...details } });
}

export const INTERNAL_MESSAGE = 'Something went wrong on our side. Please try again.';

/** Apollo `formatError`: keep typed errors, mask everything else. */
export function formatError(
  formatted: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const code = formatted.extensions?.code;
  const original = unwrapResolverError(error);
  // Errors thrown by resolvers must be GraphQLErrors we created; request errors come from Apollo.
  const isTyped =
    typeof code === 'string' &&
    passThrough.has(code) &&
    (original instanceof GraphQLError ||
      REQUEST_ERROR_CODES.includes(code) ||
      code === 'BAD_USER_INPUT');
  if (isTyped) {
    const { stacktrace: _stacktrace, ...extensions } = formatted.extensions ?? {};
    return { ...formatted, extensions };
  }
  logger.error('Unexpected error', {
    path: formatted.path?.join('.'),
    error: original instanceof Error ? (original.stack ?? original.message) : String(original),
  });
  return {
    message: INTERNAL_MESSAGE,
    path: formatted.path,
    locations: formatted.locations,
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  };
}
