import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';
import { ORDER_STATUSES, type OrderStatus } from './enums.js';

/** Copy of the delivery address taken when the order is placed (orders.shipping_address). */
export interface ShippingAddressSnapshot {
  firstName: string;
  lastName: string | null;
  email: string;
  phoneCode: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pin: string;
  country: string;
}

/**
 * `orders`: holds price and address snapshots, so later edits don't change history.
 * BR-03: subtotal + tax_amount + delivery_charge − discount_amount − points_value = total_amount.
 * BR-01: cancellable_until = confirmed_at + order.cancelWindowHours (copied from config).
 */
export class Order extends Model<InferAttributes<Order>, InferCreationAttributes<Order>> {
  declare id: CreationOptional<string>;
  declare orderNumber: string;
  declare userId: string;
  declare status: CreationOptional<OrderStatus>;
  declare shippingAddress: ShippingAddressSnapshot;
  declare subtotal: string;
  declare taxRate: string;
  declare taxAmount: string;
  declare deliveryCharge: CreationOptional<string>;
  declare couponId: CreationOptional<string | null>;
  declare couponCode: CreationOptional<string | null>;
  declare discountAmount: CreationOptional<string>;
  declare pointsRedeemed: CreationOptional<number>;
  declare pointsValue: CreationOptional<string>;
  declare totalAmount: string;
  declare pointsEarned: CreationOptional<number>;
  declare currency: CreationOptional<string>;
  declare placedAt: Date;
  declare confirmedAt: CreationOptional<Date | null>;
  declare cancellableUntil: CreationOptional<Date | null>;
  declare cancelledAt: CreationOptional<Date | null>;
  declare cancelReason: CreationOptional<string | null>;
  /** Who cancelled: the customer (= userId) or an admin (T-11.5). */
  declare cancelledByUserId: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Order.init(
      {
        id: uuidPrimaryKey,
        orderNumber: { type: DataTypes.STRING(20), allowNull: false, unique: true },
        userId: { type: DataTypes.UUID, allowNull: false },
        status: {
          type: DataTypes.ENUM(...ORDER_STATUSES),
          allowNull: false,
          defaultValue: 'pending_payment',
        },
        shippingAddress: { type: DataTypes.JSONB, allowNull: false },
        subtotal: { type: money, allowNull: false },
        taxRate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
        taxAmount: { type: money, allowNull: false },
        deliveryCharge: { type: money, allowNull: false, defaultValue: '0.00' },
        couponId: DataTypes.UUID,
        couponCode: DataTypes.STRING(30),
        discountAmount: { type: money, allowNull: false, defaultValue: '0.00' },
        pointsRedeemed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        pointsValue: { type: money, allowNull: false, defaultValue: '0.00' },
        totalAmount: { type: money, allowNull: false, validate: { min: 0 } },
        pointsEarned: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
        placedAt: { type: DataTypes.DATE, allowNull: false },
        confirmedAt: DataTypes.DATE,
        cancellableUntil: DataTypes.DATE,
        cancelledAt: DataTypes.DATE,
        cancelReason: DataTypes.STRING(255),
        cancelledByUserId: DataTypes.UUID,
        ...timestamps,
      },
      { sequelize, tableName: 'orders' },
    );
  }
}
