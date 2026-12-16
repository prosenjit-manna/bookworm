import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';
import { GIFT_POINT_TRANSACTION_TYPES, type GiftPointTransactionType } from './enums.js';

/** `gift_point_transactions`: audit ledger of earned, redeemed and reversed points. BR-08 */
export class GiftPointTransaction extends Model<
  InferAttributes<GiftPointTransaction>,
  InferCreationAttributes<GiftPointTransaction>
> {
  declare id: CreationOptional<string>;
  declare walletId: string;
  declare orderId: CreationOptional<string | null>;
  declare type: GiftPointTransactionType;
  /** Positive = added, negative = spent. */
  declare points: number;
  declare balanceAfter: number;
  declare note: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    GiftPointTransaction.init(
      {
        id: uuidPrimaryKey,
        walletId: { type: DataTypes.UUID, allowNull: false },
        orderId: DataTypes.UUID,
        type: { type: DataTypes.ENUM(...GIFT_POINT_TRANSACTION_TYPES), allowNull: false },
        points: { type: DataTypes.INTEGER, allowNull: false },
        balanceAfter: { type: DataTypes.INTEGER, allowNull: false },
        note: DataTypes.STRING(255),
        ...timestamps,
      },
      { sequelize, tableName: 'gift_point_transactions' },
    );
  }
}
