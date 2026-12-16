import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';
import { POLICY_TYPES, type PolicyType } from './enums.js';

/** `store_policies`: policy text (cancellation, returns...). Numeric rules stay in config. */
export class StorePolicy extends Model<
  InferAttributes<StorePolicy>,
  InferCreationAttributes<StorePolicy>
> {
  declare id: CreationOptional<string>;
  declare storeId: string;
  declare type: PolicyType;
  declare title: string;
  declare content: string;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    StorePolicy.init(
      {
        id: uuidPrimaryKey,
        storeId: { type: DataTypes.UUID, allowNull: false },
        type: { type: DataTypes.ENUM(...POLICY_TYPES), allowNull: false },
        title: { type: DataTypes.STRING(150), allowNull: false },
        content: { type: DataTypes.TEXT, allowNull: false },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps,
      },
      {
        sequelize,
        tableName: 'store_policies',
        indexes: [{ unique: true, fields: ['store_id', 'type'] }],
      },
    );
  }
}
