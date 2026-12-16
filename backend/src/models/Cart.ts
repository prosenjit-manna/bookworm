import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `carts`: one active cart per user. Guest carts stay in the browser (BR-04). */
export class Cart extends Model<InferAttributes<Cart>, InferCreationAttributes<Cart>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare couponId: CreationOptional<string | null>;
  declare pointsToRedeem: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Cart.init(
      {
        id: uuidPrimaryKey,
        userId: { type: DataTypes.UUID, allowNull: false, unique: true },
        couponId: DataTypes.UUID,
        pointsToRedeem: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
          validate: { min: 0 },
        },
        ...timestamps,
      },
      { sequelize, tableName: 'carts' },
    );
  }
}
