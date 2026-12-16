import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { timestamps, uuidPrimaryKey } from './common.js';

/** `addresses`: saved delivery addresses; one default per user. FR-CHK-01..02 */
export class Address extends Model<InferAttributes<Address>, InferCreationAttributes<Address>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare firstName: string;
  declare lastName: CreationOptional<string | null>;
  declare email: string;
  declare phoneCode: CreationOptional<string>;
  declare phone: string;
  declare line1: string;
  declare line2: CreationOptional<string | null>;
  declare city: string;
  declare state: string;
  declare pin: string;
  declare country: CreationOptional<string>;
  declare isDefault: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Address.init(
      {
        id: uuidPrimaryKey,
        userId: { type: DataTypes.UUID, allowNull: false },
        firstName: { type: DataTypes.STRING(100), allowNull: false },
        lastName: DataTypes.STRING(100),
        email: { type: DataTypes.STRING(255), allowNull: false, validate: { isEmail: true } },
        phoneCode: { type: DataTypes.STRING(5), allowNull: false, defaultValue: '+91' },
        phone: { type: DataTypes.STRING(15), allowNull: false },
        line1: { type: DataTypes.STRING(255), allowNull: false },
        line2: DataTypes.STRING(255),
        city: { type: DataTypes.STRING(100), allowNull: false },
        state: { type: DataTypes.STRING(100), allowNull: false },
        pin: { type: DataTypes.CHAR(6), allowNull: false, validate: { is: /^\d{6}$/ } },
        country: { type: DataTypes.STRING(100), allowNull: false, defaultValue: 'India' },
        isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        ...timestamps,
      },
      { sequelize, tableName: 'addresses' },
    );
  }
}
