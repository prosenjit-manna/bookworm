// health, storeConfig and storePolicies.

import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { listStorePolicies } from '../services/catalogService.js';

/** Public store settings in the schema's StoreConfig shape (BRD §17.1, T-4.9). */
export function publicStoreConfig() {
  const c = storeConfig;
  return {
    currency: c.currency,
    defaultCountry: c.defaultCountry,
    defaultPhoneCode: c.defaultPhoneCode,
    taxRatePercent: c.tax.ratePercent,
    delivery: c.delivery,
    giftPoints: c.giftPoints,
    cancelWindowHours: c.order.cancelWindowHours,
    reviewMaxLength: c.review.maxLength,
    authMethods: c.auth.methods,
    allowRegistration: c.auth.allowRegistration,
    features: c.features,
    skipPayment: c.payment.skipPayment,
    paymentGateways: c.payment.gateways,
  };
}

async function databaseUp() {
  try {
    await sequelize.authenticate();
    return true;
  } catch {
    return false;
  }
}

export const systemResolvers = {
  Query: {
    health: async () => ({ status: 'ok', database: await databaseUp(), time: new Date() }),
    storeConfig: () => publicStoreConfig(),
    storePolicies: () => listStorePolicies(),
  },
};
