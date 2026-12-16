import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { serialPrimaryKey, timestamps } from './common.js';

/** `languages`: ISO 639-1 code and name (Language filter, FR-CAT-07). */
export class Language extends Model<InferAttributes<Language>, InferCreationAttributes<Language>> {
  declare id: CreationOptional<number>;
  declare code: string;
  declare name: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Language.init(
      {
        id: serialPrimaryKey,
        code: { type: DataTypes.STRING(10), allowNull: false, unique: true },
        name: { type: DataTypes.STRING(50), allowNull: false },
        ...timestamps,
      },
      { sequelize, tableName: 'languages' },
    );
  }
}
