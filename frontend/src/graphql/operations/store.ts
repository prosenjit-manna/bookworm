import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreConfig } from '../../types';

/** Raw `storeConfig` result: Decimal values arrive as strings, enums in upper case. */
export interface StoreConfigQuery {
  storeConfig: {
    currency: string;
    defaultCountry: string;
    defaultPhoneCode: string;
    taxRatePercent: string;
    delivery: { freeAbove: string; charge: string; estimateDays: number };
    giftPoints: { earnPer: string; pointValue: string; maxRedeemPercent: number };
    cancelWindowHours: number;
    reviewMaxLength: number;
    allowRegistration: boolean;
    features: { storeAdmin: boolean; returns: boolean };
    skipPayment: boolean;
    paymentGateways: { paypal: { enabled: boolean; currency: string } };
  };
}

/** Public store settings (tax, delivery, gift points, features, payment gateways...). BRD §17.1 */
export const STORE_CONFIG_QUERY: TypedDocumentNode<StoreConfigQuery> = gql`
  query StoreConfig {
    storeConfig {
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
`;

/** Parses decimal strings into numbers for the UI. */
export const toStoreConfig = ({ storeConfig: c }: StoreConfigQuery): StoreConfig => ({
  ...c,
  taxRatePercent: Number(c.taxRatePercent),
  delivery: {
    freeAbove: Number(c.delivery.freeAbove),
    charge: Number(c.delivery.charge),
    estimateDays: c.delivery.estimateDays,
  },
  giftPoints: {
    earnPer: Number(c.giftPoints.earnPer),
    pointValue: Number(c.giftPoints.pointValue),
    maxRedeemPercent: c.giftPoints.maxRedeemPercent,
  },
});
