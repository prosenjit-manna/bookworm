// Turns an Apollo error into a message the user can read.

import { CombinedGraphQLErrors } from '@apollo/client';

/**
 * The API's own message (or its first field error, e.g. "You have already reviewed
 * this book."), or a connection message when the server cannot be reached.
 */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!CombinedGraphQLErrors.is(error)) return 'Cannot reach the server. Please try again.';
  const first = error.errors[0];
  if (!first) return fallback;
  const fieldErrors = first.extensions?.fieldErrors as Record<string, string> | undefined;
  return (fieldErrors && Object.values(fieldErrors)[0]) ?? first.message ?? fallback;
}

/** A value from the first error's `extensions`, e.g. `maxPoints` with POINTS_LIMIT_EXCEEDED. */
export const apiErrorDetail = (error: unknown, key: string): unknown =>
  CombinedGraphQLErrors.is(error) ? error.errors[0]?.extensions?.[key] : undefined;

/** The API error code (`extensions.code`), e.g. POINTS_LIMIT_EXCEEDED. */
export const apiErrorCode = (error: unknown): string | undefined =>
  apiErrorDetail(error, 'code') as string | undefined;
