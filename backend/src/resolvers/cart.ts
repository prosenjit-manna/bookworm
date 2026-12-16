// Cart (T-5.8, FR-CRT-01..03) and guest-cart merge after login (BR-04). Rules: services/cartService.ts.
// Coupon and gift points (T-5.12, FR-ORD-08, FR-ORD-09); Cart.pricing is the Grand Total
// panel from services/pricingService.ts. Every field is @auth in the schema.

import type { GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import {
  addToCartArgs,
  cartItemArgs,
  couponCodeArgs,
  mergeGuestCartArgs,
  pointsArgs,
  updateCartItemArgs,
  validate,
} from '../graphql/validation.js';
import {
  addToCart,
  applyCoupon,
  cartPricing,
  cartView,
  type CartView,
  clearCart,
  mergeGuestCart,
  removeCartItem,
  removeCoupon,
  setPointsToRedeem,
  updateCartItem,
} from '../services/cartService.js';
import { checkCoupon, couponView } from '../services/couponService.js';

/** Runs a cart change for the logged-in user, then returns the fresh cart. */
async function thenCart(ctx: GraphQLContext, change?: (userId: string) => Promise<unknown>) {
  const user = requireUser(ctx);
  if (change) await change(user.id);
  return cartView(ctx.roleCode, user.id);
}

export const cartResolvers = {
  Query: {
    cart: (_: unknown, __: unknown, ctx: GraphQLContext) => thenCart(ctx),
    /** Checks a code against the current cart subtotal without applying it. FR-ORD-08 */
    validateCoupon: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { code } = validate(couponCodeArgs, args);
      const user = requireUser(ctx);
      const { subtotal } = await cartPricing(await cartView(ctx.roleCode, user.id), user.id);
      return couponView(await checkCoupon(code, user.id, subtotal));
    },
  },
  Mutation: {
    addToCart: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { bookId, quantity } = validate(addToCartArgs, args);
      return thenCart(ctx, (userId) => addToCart(ctx.roleCode, userId, bookId, quantity));
    },
    updateCartItem: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { itemId, quantity } = validate(updateCartItemArgs, args);
      return thenCart(ctx, (userId) => updateCartItem(ctx.roleCode, userId, itemId, quantity));
    },
    removeCartItem: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { itemId } = validate(cartItemArgs, args);
      return thenCart(ctx, (userId) => removeCartItem(userId, itemId));
    },
    clearCart: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      thenCart(ctx, (userId) => clearCart(userId)),
    mergeGuestCart: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { items } = validate(mergeGuestCartArgs, args);
      return thenCart(ctx, (userId) => mergeGuestCart(ctx.roleCode, userId, items));
    },
    applyCoupon: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { code } = validate(couponCodeArgs, args);
      return thenCart(ctx, (userId) => applyCoupon(ctx.roleCode, userId, code));
    },
    removeCoupon: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      thenCart(ctx, (userId) => removeCoupon(userId)),
    setPointsToRedeem: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { points } = validate(pointsArgs, args);
      return thenCart(ctx, (userId) => setPointsToRedeem(ctx.roleCode, userId, points));
    },
  },
  Cart: {
    pricing: (view: CartView) => cartPricing(view, view.cart.userId),
  },
};
