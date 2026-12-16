// register, login, logout and me (T-5.1). FR-MEM-01..04

import type { GraphQLContext } from '../graphql/context.js';
import type { Role } from '../models/Role.js';
import type { User } from '../models/User.js';
import { login, register } from '../services/authService.js';
import { cartItemCount } from '../services/cartService.js';
import { logger } from '../utils/logger.js';

export const authResolvers = {
  Query: {
    me: (_: unknown, __: unknown, ctx: GraphQLContext) => ctx.user?.record ?? null,
  },
  Mutation: {
    register: (_: unknown, args: { input: unknown }) => register(args.input),
    login: (_: unknown, args: { input: unknown }) => login(args.input),
    // Stateless JWT: nothing to revoke on the server; the client discards the token. FR-MEM-04
    logout: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      logger.info('User logged out', { user: ctx.user?.id, requestId: ctx.requestId });
      return true;
    },
  },
  User: {
    // Loaded with the user in the context and in login/register; fetched only if missing.
    role: (user: User) =>
      (user.get('role') as Role | undefined) ?? user.sequelize.models.Role.findByPk(user.roleId),
    /** Header badge: quantities of visible books in the cart. FR-CRT-02 */
    cartItemCount: (user: User, _: unknown, ctx: GraphQLContext) =>
      cartItemCount(ctx.roleCode, user.id),
  },
};
