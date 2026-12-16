import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';

/** `wallets`: gift-point balance and wallet money, one per user. FR-ORD-09, FR-PAY-07 */
export class Wallet extends Model<InferAttributes<Wallet>, InferCreationAttributes<Wallet>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare pointsBalance: CreationOptional<number>;
  declare balance: CreationOptional<string>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Wallet.init(
      {
        id: uuidPrimaryKey,
        userId: { type: DataTypes.UUID, allowNull: false, unique: true },
        pointsBalance: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
          validate: { min: 0 },
        },
        balance: { type: money, allowNull: false, defaultValue: '0.00', validate: { min: 0 } },
        ...timestamps,
      },
      { sequelize, tableName: 'wallets' },
    );
  }
}
