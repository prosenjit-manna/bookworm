// Gift points and wallet (T-5.17, FR-PAY-07). Rules: services/walletService.ts. @auth in the schema.

import type { GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import { pageArgs, validate } from '../graphql/validation.js';
import type { GiftPointTransaction } from '../models/GiftPointTransaction.js';
import { getAdminOrder } from '../services/adminOrderService.js';
import { getOrder } from '../services/orderService.js';
import { pointTransactions, walletView, type WalletView } from '../services/walletService.js';

export const walletResolvers = {
  Query: {
    wallet: (_: unknown, __: unknown, ctx: GraphQLContext) => walletView(requireUser(ctx).id),
  },
  Wallet: {
    transactions: (view: WalletView, args: unknown) =>
      pointTransactions(view.wallet.id, validate(pageArgs, args).page),
  },
  GiftPointTransaction: {
    /**
     * The order that caused the move (null for e.g. the welcome bonus). An admin reads other
     * accounts' histories (T-11.13), so for them any order; otherwise only one's own.
     */
    order: (t: GiftPointTransaction, _: unknown, ctx: GraphQLContext) => {
      if (!t.orderId) return null;
      const user = requireUser(ctx);
      return user.role === 'admin' ? getAdminOrder(t.orderId) : getOrder(user.id, t.orderId);
    },
  },
};
