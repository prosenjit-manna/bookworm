// Registers every model and its associations on the Sequelize instance (T-4.4).
// Tables come from the migrations in backend/db/migrations; models must match them.
// Data model: docs/data-model.md

import type { Sequelize } from 'sequelize';
import { Address } from './Address.js';
import { Author } from './Author.js';
import { Book } from './Book.js';
import { BookCategory } from './BookCategory.js';
import { BookFormat } from './BookFormat.js';
import { Cart } from './Cart.js';
import { CartItem } from './CartItem.js';
import { Catalog } from './Catalog.js';
import { CatalogBook } from './CatalogBook.js';
import { CatalogRole } from './CatalogRole.js';
import { Category } from './Category.js';
import { Coupon } from './Coupon.js';
import { GiftPointTransaction } from './GiftPointTransaction.js';
import { Language } from './Language.js';
import { Order } from './Order.js';
import { OrderItem } from './OrderItem.js';
import { Payment } from './Payment.js';
import { Publisher } from './Publisher.js';
import { Review } from './Review.js';
import { Role } from './Role.js';
import { Shipment } from './Shipment.js';
import { Store } from './Store.js';
import { StorePolicy } from './StorePolicy.js';
import { User } from './User.js';
import { Wallet } from './Wallet.js';
import { WishlistItem } from './WishlistItem.js';

export const models = {
  Address,
  Author,
  Book,
  BookCategory,
  BookFormat,
  Cart,
  CartItem,
  Catalog,
  CatalogBook,
  CatalogRole,
  Category,
  Coupon,
  GiftPointTransaction,
  Language,
  Order,
  OrderItem,
  Payment,
  Publisher,
  Review,
  Role,
  Shipment,
  Store,
  StorePolicy,
  User,
  Wallet,
  WishlistItem,
};

export type Models = typeof models;

function associate() {
  // Members
  Role.hasMany(User, { foreignKey: 'roleId', as: 'users' });
  User.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
  User.hasMany(Address, { foreignKey: 'userId', as: 'addresses' });
  Address.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasOne(Wallet, { foreignKey: 'userId', as: 'wallet' });
  Wallet.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  Wallet.hasMany(GiftPointTransaction, { foreignKey: 'walletId', as: 'transactions' });
  GiftPointTransaction.belongsTo(Wallet, { foreignKey: 'walletId', as: 'wallet' });
  GiftPointTransaction.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

  // Store & catalog
  Store.hasMany(StorePolicy, { foreignKey: 'storeId', as: 'policies' });
  StorePolicy.belongsTo(Store, { foreignKey: 'storeId', as: 'store' });
  Store.hasMany(Catalog, { foreignKey: 'storeId', as: 'catalogs' });
  Catalog.belongsTo(Store, { foreignKey: 'storeId', as: 'store' });
  Catalog.belongsToMany(Book, {
    through: CatalogBook,
    foreignKey: 'catalogId',
    otherKey: 'bookId',
    as: 'books',
  });
  Book.belongsToMany(Catalog, {
    through: CatalogBook,
    foreignKey: 'bookId',
    otherKey: 'catalogId',
    as: 'catalogs',
  });
  Catalog.belongsToMany(Role, {
    through: CatalogRole,
    foreignKey: 'catalogId',
    otherKey: 'roleId',
    as: 'roles',
  });
  Role.belongsToMany(Catalog, {
    through: CatalogRole,
    foreignKey: 'roleId',
    otherKey: 'catalogId',
    as: 'catalogs',
  });

  // Books
  Category.belongsTo(Category, { foreignKey: 'parentId', as: 'parent' });
  Category.hasMany(Category, { foreignKey: 'parentId', as: 'children' });
  Author.hasMany(Book, { foreignKey: 'authorId', as: 'books' });
  Book.belongsTo(Author, { foreignKey: 'authorId', as: 'author' });
  Publisher.hasMany(Book, { foreignKey: 'publisherId', as: 'books' });
  Book.belongsTo(Publisher, { foreignKey: 'publisherId', as: 'publisher' });
  Book.belongsTo(BookFormat, { foreignKey: 'formatId', as: 'format' });
  Book.belongsTo(Language, { foreignKey: 'languageId', as: 'language' });
  Book.belongsTo(Category, { foreignKey: 'primaryCategoryId', as: 'primaryCategory' });
  Book.belongsToMany(Category, {
    through: BookCategory,
    foreignKey: 'bookId',
    otherKey: 'categoryId',
    as: 'categories',
  });
  Category.belongsToMany(Book, {
    through: BookCategory,
    foreignKey: 'categoryId',
    otherKey: 'bookId',
    as: 'books',
  });

  // Engagement
  Book.hasMany(Review, { foreignKey: 'bookId', as: 'reviews' });
  Review.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });
  User.hasMany(Review, { foreignKey: 'userId', as: 'reviews' });
  Review.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(WishlistItem, { foreignKey: 'userId', as: 'wishlistItems' });
  WishlistItem.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  WishlistItem.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });

  // Cart
  User.hasOne(Cart, { foreignKey: 'userId', as: 'cart' });
  Cart.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  Cart.belongsTo(Coupon, { foreignKey: 'couponId', as: 'coupon' });
  Cart.hasMany(CartItem, { foreignKey: 'cartId', as: 'items' });
  CartItem.belongsTo(Cart, { foreignKey: 'cartId', as: 'cart' });
  CartItem.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });

  // Orders & payments
  User.hasMany(Order, { foreignKey: 'userId', as: 'orders' });
  Order.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  Order.belongsTo(Coupon, { foreignKey: 'couponId', as: 'coupon' });
  Order.hasMany(OrderItem, { foreignKey: 'orderId', as: 'items' });
  OrderItem.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
  OrderItem.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });
  Order.hasMany(Payment, { foreignKey: 'orderId', as: 'payments' });
  Payment.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
  Order.hasMany(Shipment, { foreignKey: 'orderId', as: 'shipments' });
  Shipment.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
  Order.hasMany(GiftPointTransaction, { foreignKey: 'orderId', as: 'giftPointTransactions' });
}

let initialised = false;

/** Initialises every model once. Call after the database connection is checked. */
export function initModels(sequelize: Sequelize): Models {
  if (initialised) return models;
  for (const model of Object.values(models)) model.initModel(sequelize);
  associate();
  initialised = true;
  return models;
}
