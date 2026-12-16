// Saved addresses (T-5.11, FR-CHK-01, FR-CHK-02, FR-CHK-05). Input is validated with
// `addressInput` (required fields, e-mail, 10-digit phone, 6-digit PIN) before it gets here.
//
// Default address rules (the database allows one default per user):
// - The first address a user saves becomes the default.
// - isDefault: true on create or update makes that address the default (the old default is
//   unset first, in the same transaction). isDefault: false never unsets the default, so an
//   edit without the flag cannot leave the user without one; use setDefaultAddress instead.
// - Deleting the default makes the most recently added remaining address the default.
// Orders keep a copy of the address, so deleting one never changes past orders.

import type { Transaction } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { Address } from '../models/Address.js';
import { models } from '../models/index.js';

/** A user may keep at most this many saved addresses. */
export const MAX_ADDRESSES = 20;

export interface AddressData {
  firstName: string;
  lastName?: string;
  email: string;
  phoneCode: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pin: string;
  country: string;
  isDefault?: boolean;
}

/** Default first, then newest. */
export function listAddresses(userId: string) {
  return models.Address.findAll({
    where: { userId },
    order: [
      ['isDefault', 'DESC'],
      ['createdAt', 'DESC'],
      ['id', 'ASC'],
    ],
  });
}

/** The user's address, or NOT_FOUND (also for another user's address). */
export async function ownAddress(
  userId: string,
  id: string,
  transaction?: Transaction,
): Promise<Address> {
  const address = await models.Address.findOne({ where: { id, userId }, transaction });
  if (!address) throw appError('NOT_FOUND', 'Address not found.');
  return address;
}

/** Serialises address-book changes of one user (default flag, count limit). */
async function lockUser(userId: string, transaction: Transaction) {
  await models.User.findByPk(userId, {
    attributes: ['id'],
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
}

async function makeDefault(address: Address, transaction: Transaction) {
  await models.Address.update(
    { isDefault: false },
    { where: { userId: address.userId, isDefault: true }, transaction },
  );
  await address.update({ isDefault: true }, { transaction });
}

const columns = ({ isDefault: _ignored, ...data }: AddressData) => ({
  ...data,
  lastName: data.lastName ?? null,
  line2: data.line2 ?? null,
});

/** Saves a new address; `outer` lets checkout save it inside its own transaction. */
export async function createAddress(userId: string, data: AddressData, outer?: Transaction) {
  const run = async (transaction: Transaction) => {
    await lockUser(userId, transaction);
    const count = await models.Address.count({ where: { userId }, transaction });
    if (count >= MAX_ADDRESSES)
      throw appError('BAD_USER_INPUT', `You can save up to ${MAX_ADDRESSES} addresses.`);
    const address = await models.Address.create(
      { ...columns(data), userId, isDefault: false },
      { transaction },
    );
    if (count === 0 || data.isDefault) await makeDefault(address, transaction);
    return address;
  };
  return outer ? run(outer) : sequelize.transaction(run);
}

export function updateAddress(userId: string, id: string, data: AddressData) {
  return sequelize.transaction(async (transaction) => {
    await lockUser(userId, transaction);
    const address = await ownAddress(userId, id, transaction);
    await address.update(columns(data), { transaction });
    if (data.isDefault && !address.isDefault) await makeDefault(address, transaction);
    return address;
  });
}

export function setDefaultAddress(userId: string, id: string) {
  return sequelize.transaction(async (transaction) => {
    await lockUser(userId, transaction);
    const address = await ownAddress(userId, id, transaction);
    if (!address.isDefault) await makeDefault(address, transaction);
    return address;
  });
}

export function deleteAddress(userId: string, id: string) {
  return sequelize.transaction(async (transaction) => {
    await lockUser(userId, transaction);
    const address = await ownAddress(userId, id, transaction);
    await address.destroy({ transaction });
    if (address.isDefault) {
      const next = await models.Address.findOne({
        where: { userId },
        order: [
          ['createdAt', 'DESC'],
          ['id', 'ASC'],
        ],
        transaction,
      });
      if (next) await makeDefault(next, transaction);
    }
    return true;
  });
}
