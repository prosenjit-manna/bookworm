import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { money, timestamps, uuidPrimaryKey } from './common.js';
import { DISCOUNT_TYPES, type DiscountType } from './enums.js';

/** `coupons`: flat or percent discounts. FR-ORD-08 */
export class Coupon extends Model<InferAttributes<Coupon>, InferCreationAttributes<Coupon>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare description: CreationOptional<string | null>;
  declare discountType: DiscountType;
  declare discountValue: string;
  declare maxDiscount: CreationOptional<string | null>;
  declare minOrderAmount: CreationOptional<string>;
  declare validFrom: Date;
  declare validTo: CreationOptional<Date | null>;
  declare usageLimit: CreationOptional<number | null>;
  declare perUserLimit: CreationOptional<number>;
  declare usedCount: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Coupon.init(
      {
        id: uuidPrimaryKey,
        code: {
          type: DataTypes.STRING(30),
          allowNull: false,
          unique: true,
          // Stored upper-case so codes match however they are typed.
          set(value: string) {
            this.setDataValue('code', value.trim().toUpperCase());
          },
        },
        description: DataTypes.STRING(255),
        discountType: { type: DataTypes.ENUM(...DISCOUNT_TYPES), allowNull: false },
        discountValue: { type: money, allowNull: false, validate: { min: 0.01 } },
        maxDiscount: money,
        minOrderAmount: { type: money, allowNull: false, defaultValue: '0.00' },
        validFrom: { type: DataTypes.DATE, allowNull: false },
        validTo: DataTypes.DATE,
        usageLimit: DataTypes.INTEGER,
        perUserLimit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
        usedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      { sequelize, tableName: 'coupons' },
    );
  }
}
