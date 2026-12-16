// Resolver guards (T-5.2, FR-MEM-05). Roles rank guest < customer < admin, so a field
// that needs CUSTOMER is also open to admins. The @auth directive uses requireRole();
// resolvers use requireUser() and assertOwner() for per-record checks.

import type { AuthUser, GraphQLContext, RoleCode } from './context.js';
import { appError } from './errors.js';

const ROLE_RANK: Record<RoleCode, number> = { guest: 0, customer: 1, admin: 2 };

/** True when `role` is `required` or higher. */
export function hasRole(role: RoleCode, required: RoleCode): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

/** The logged-in user, or UNAUTHENTICATED for guests. */
export function requireUser(ctx: GraphQLContext): AuthUser {
  if (!ctx.user) throw appError('UNAUTHENTICATED', 'Please log in to continue.');
  return ctx.user;
}

/** The logged-in user with at least `required`; guests get UNAUTHENTICATED, others FORBIDDEN. */
export function requireRole(ctx: GraphQLContext, required: RoleCode): AuthUser {
  const user = requireUser(ctx);
  if (!hasRole(user.role, required)) throw appError('FORBIDDEN', 'You do not have access to this.');
  return user;
}

/**
 * A record that belongs to another user answers NOT_FOUND, the same as one that does not
 * exist, so ids of other people's orders, addresses, etc. cannot be probed.
 */
export function assertOwner<T extends { userId: string }>(
  ctx: GraphQLContext,
  record: T | null | undefined,
  what = 'Item',
): T {
  const user = requireUser(ctx);
  if (!record || record.userId !== user.id) throw appError('NOT_FOUND', `${what} not found.`);
  return record;
}
