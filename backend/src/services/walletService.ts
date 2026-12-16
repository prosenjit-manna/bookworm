// Gift points and wallet (T-5.17, FR-PAY-07, FR-ORD-09). Points are earned when an order is
// paid and spent at checkout (services/orderService.ts), given back or taken back when an
// order is cancelled or returned (services/cancellationService.ts). Every move is a row in
// gift_point_transactions with the balance after it, so the history explains the balance.
// `balance` is wallet money (₹); nothing adds to it yet, it is shown as stored.

import { storeConfig } from '../config/storeConfig.js';
import type { Wallet } from '../models/Wallet.js';
import { models } from '../models/index.js';
import { toPage, type PageArgs } from './bookService.js';
import { fromPaise, toPaise } from './pricingService.js';

export interface WalletView {
  wallet: Wallet;
  pointsBalance: number;
  /** ₹ value of the points balance (pointsBalance × giftPoints.pointValue). */
  pointsValue: string;
  balance: string;
}

/** The user's wallet (created if missing, e.g. for accounts made before wallets existed). */
export async function walletView(userId: string): Promise<WalletView> {
  const [wallet] = await models.Wallet.findOrCreate({ where: { userId } });
  return {
    wallet,
    pointsBalance: wallet.pointsBalance,
    pointsValue: fromPaise(wallet.pointsBalance * toPaise(storeConfig.giftPoints.pointValue)),
    balance: fromPaise(toPaise(wallet.balance)),
  };
}

/** Points history, newest first. */
export async function pointTransactions(walletId: string, page: PageArgs) {
  const { rows, count } = await models.GiftPointTransaction.findAndCountAll({
    where: { walletId },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: page.pageSize,
    offset: (page.page - 1) * page.pageSize,
  });
  return toPage(rows, page, count);
}
