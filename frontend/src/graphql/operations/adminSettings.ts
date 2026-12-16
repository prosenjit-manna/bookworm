// Admin Console: store settings, read-only (T-11.14, FR-ADM-14, BRD §17.1). The values come
// from backend/src/config/store.config.json on the server, as the shop reads them.

import { gql, type TypedDocumentNode } from '@apollo/client';

export interface AdminStoreSettings {
  configFile: string;
  timezone: string;
  lowStockThreshold: number;
  store: {
    currency: string;
    defaultCountry: string;
    defaultPhoneCode: string;
    taxRatePercent: string;
    delivery: { freeAbove: string; charge: string; estimateDays: number };
    giftPoints: { earnPer: string; pointValue: string; maxRedeemPercent: number };
    cancelWindowHours: number;
    reviewMaxLength: number;
    authMethods: string[];
    allowRegistration: boolean;
    features: { storeAdmin: boolean; returns: boolean };
    skipPayment: boolean;
    paymentGateways: { paypal: { enabled: boolean; currency: string } };
  };
}

export const ADMIN_STORE_SETTINGS_QUERY: TypedDocumentNode<{
  adminStoreSettings: AdminStoreSettings;
}> = gql`
  query AdminStoreSettings {
    adminStoreSettings {
      configFile
      timezone
      lowStockThreshold
      store {
        currency
        defaultCountry
        defaultPhoneCode
        taxRatePercent
        delivery {
          freeAbove
          charge
          estimateDays
        }
        giftPoints {
          earnPer
          pointValue
          maxRedeemPercent
        }
        cancelWindowHours
        reviewMaxLength
        authMethods
        allowRegistration
        features {
          storeAdmin
          returns
        }
        skipPayment
        paymentGateways {
          paypal {
            enabled
            currency
          }
        }
      }
    }
  }
`;
