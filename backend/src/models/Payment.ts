import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from './enums.js';

/**
 * `payments`: many per order (retries, refunds).
 * `gatewayRef` is the gateway's order ID (PayPal order ID) and `gatewayCaptureRef` its payment ID
 * (PayPal capture ID, used for refunds). Both are unique in the database.
 * Never stored: full card number, CVV or expiry (NFR-06).
 */
export class Payment extends Model<InferAttributes<Payment>, InferCreationAttributes<Payment>> {
  declare id: CreationOptional<string>;
  declare orderId: string;
  declare method: PaymentMethod;
  declare status: CreationOptional<PaymentStatus>;
  declare amount: string;
  declare currency: CreationOptional<string>;
  declare gatewayRef: CreationOptional<string | null>;
  declare gatewayCaptureRef: CreationOptional<string | null>;
  declare cardBrand: CreationOptional<string | null>;
  declare cardLast4: CreationOptional<string | null>;
  /** Stored masked, e.g. ab***@okbank. */
  declare upiId: CreationOptional<string | null>;
  declare failureReason: CreationOptional<string | null>;
  declare paidAt: CreationOptional<Date | null>;
  declare refundAmount: CreationOptional<string | null>;
  declare refundedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Payment.init(
      {
        id: uuidPrimaryKey,
        orderId: { type: DataTypes.UUID, allowNull: false },
        method: { type: DataTypes.ENUM(...PAYMENT_METHODS), allowNull: false },
        status: {
          type: DataTypes.ENUM(...PAYMENT_STATUSES),
          allowNull: false,
          defaultValue: 'initiated',
        },
        amount: { type: money, allowNull: false, validate: { min: 0.01 } },
        currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
        gatewayRef: { type: DataTypes.STRING(100), unique: true },
        gatewayCaptureRef: { type: DataTypes.STRING(100), unique: true },
        cardBrand: DataTypes.STRING(20),
        cardLast4: { type: DataTypes.CHAR(4), validate: { is: /^\d{4}$/ } },
        upiId: DataTypes.STRING(100),
        failureReason: DataTypes.STRING(255),
        paidAt: DataTypes.DATE,
        refundAmount: money,
        refundedAt: DataTypes.DATE,
        ...timestamps,
      },
      { sequelize, tableName: 'payments' },
    );
  }
}
