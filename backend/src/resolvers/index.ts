// All resolvers. Root fields without a resolver answer NOT_IMPLEMENTED (see graphql/schema.ts)
// until their Phase 5 task adds them.

import { DateScalar, DateTimeScalar, DecimalScalar } from '../graphql/scalars.js';
import { addressResolvers } from './addresses.js';
import { adminResolvers } from './admin.js';
import { authResolvers } from './auth.js';
import { bookResolvers } from './books.js';
import { cartResolvers } from './cart.js';
import { catalogueResolvers } from './catalogue.js';
import { orderResolvers } from './orders.js';
import { recommendationResolvers } from './recommendations.js';
import { reviewResolvers } from './reviews.js';
import { storeAdminResolvers } from './storeAdmin.js';
import { systemResolvers } from './system.js';
import { walletResolvers } from './wallet.js';
import { wishlistResolvers } from './wishlist.js';

export const resolvers = {
  Decimal: DecimalScalar,
  DateTime: DateTimeScalar,
  Date: DateScalar,
  Query: {
    ...systemResolvers.Query,
    ...catalogueResolvers.Query,
    ...bookResolvers.Query,
    ...recommendationResolvers.Query,
    ...cartResolvers.Query,
    ...wishlistResolvers.Query,
    ...authResolvers.Query,
    ...addressResolvers.Query,
    ...orderResolvers.Query,
    ...walletResolvers.Query,
    ...storeAdminResolvers.Query,
    ...adminResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...cartResolvers.Mutation,
    ...wishlistResolvers.Mutation,
    ...reviewResolvers.Mutation,
    ...addressResolvers.Mutation,
    ...orderResolvers.Mutation,
    ...storeAdminResolvers.Mutation,
    ...adminResolvers.Mutation,
  },
  Category: { ...catalogueResolvers.Category, ...adminResolvers.Category },
  Coupon: adminResolvers.Coupon,
  Book: {
    ...bookResolvers.Book,
    ...recommendationResolvers.Book,
    ...wishlistResolvers.Book,
    ...reviewResolvers.Book,
    ...adminResolvers.Book,
  },
  Cart: cartResolvers.Cart,
  Review: { ...reviewResolvers.Review, ...adminResolvers.Review },
  Order: orderResolvers.Order,
  OrderItem: orderResolvers.OrderItem,
  Shipment: orderResolvers.Shipment,
  Wallet: walletResolvers.Wallet,
  GiftPointTransaction: walletResolvers.GiftPointTransaction,
  Store: storeAdminResolvers.Store,
  Catalog: storeAdminResolvers.Catalog,
  Author: { ...bookResolvers.Author, ...adminResolvers.Author },
  Publisher: { ...bookResolvers.Publisher, ...adminResolvers.Publisher },
  User: { ...authResolvers.User, ...adminResolvers.User },
};
