// Order fulfilment (T-11.4, FR-ADM-05, BR-09).
//
// A delivery (forward) shipment moves one step at a time:
//   pending → packed → shipped → out_for_delivery → delivered
// and the order follows it: CONFIRMED until shipped, then SHIPPED, then DELIVERED.
// - Each step stores its time (packed_at, shipped_at, out_for_delivery_at, delivered_at).
// - SHIPPED needs a carrier and a tracking number (given now or at an earlier step).
// - Anything else (a skipped or repeated step, going back, a cancelled shipment or order,
//   a return shipment) is ORDER_STATUS_INVALID.
// - Once the order is SHIPPED the customer can no longer cancel it (cancelOrder only
//   accepts CONFIRMED orders). Orders with only eBooks get no shipment: they are DELIVERED
//   at confirmation (orderService.confirmOrder).

import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { OrderStatus, ShipmentStatus } from '../models/enums.js';
import { models } from '../models/index.js';
import type { Shipment } from '../models/Shipment.js';

/** The delivery steps in order. `cancelled` is not a step (cancelOrder sets it). */
export const SHIPMENT_STEPS: readonly ShipmentStatus[] = [
  'pending',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
];

/** The only status the shipment may move to next, or null (finished, cancelled, return). */
export function nextShipmentStatus(
  shipment: Pick<Shipment, 'direction' | 'status'>,
): ShipmentStatus | null {
  if (shipment.direction !== 'forward') return null;
  const i = SHIPMENT_STEPS.indexOf(shipment.status);
  return i >= 0 && i < SHIPMENT_STEPS.length - 1 ? SHIPMENT_STEPS[i + 1] : null;
}

const stepName: Record<ShipmentStatus, string> = {
  pending: 'not packed yet',
  packed: 'packed',
  shipped: 'shipped',
  out_for_delivery: 'out for delivery',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

/** Orders whose shipment can still move. */
const FULFILLABLE: readonly OrderStatus[] = ['confirmed', 'shipped'];

/** Which time column each step sets, and the order status it leads to (if it changes). */
const stepEffects: Partial<Record<ShipmentStatus, { time: keyof Shipment; order?: OrderStatus }>> =
  {
    packed: { time: 'packedAt' },
    shipped: { time: 'shippedAt', order: 'shipped' },
    out_for_delivery: { time: 'outForDeliveryAt' },
    delivered: { time: 'deliveredAt', order: 'delivered' },
  };

export interface ShipmentUpdate {
  shipmentId: string;
  status: ShipmentStatus;
  carrier?: string;
  trackingNumber?: string;
}

/**
 * Moves a delivery shipment one step forward and updates its order (BR-09). Locks the
 * order, then the shipment (the same order cancelOrder uses). Returns the order's id.
 * Errors: NOT_FOUND, ORDER_STATUS_INVALID, BAD_USER_INPUT (carrier / tracking for SHIPPED).
 */
export async function updateShipment({
  shipmentId,
  status,
  carrier,
  trackingNumber,
}: ShipmentUpdate): Promise<string> {
  const found = await models.Shipment.findByPk(shipmentId, { attributes: ['id', 'orderId'] });
  if (!found) throw appError('NOT_FOUND', 'Shipment not found.');

  return sequelize.transaction(async (transaction) => {
    const order = await models.Order.findByPk(found.orderId, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    const shipment = await models.Shipment.findByPk(shipmentId, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!order || !shipment) throw appError('NOT_FOUND', 'Shipment not found.');

    if (shipment.direction !== 'forward')
      throw appError('ORDER_STATUS_INVALID', 'Return shipments cannot be updated here.');
    if (!FULFILLABLE.includes(order.status))
      throw appError(
        'ORDER_STATUS_INVALID',
        `Order ${order.orderNumber} is ${order.status.replace('_', ' ')}, so its shipment cannot change.`,
      );
    const current = shipment.status as ShipmentStatus;
    const next = nextShipmentStatus(shipment);
    if (status !== next)
      throw appError(
        'ORDER_STATUS_INVALID',
        next
          ? `This shipment is ${stepName[current]}; the next step is ${stepName[next]}.`
          : `This shipment is ${stepName[current]} and cannot change.`,
        { currentStatus: current.toUpperCase(), nextStatus: next?.toUpperCase() ?? null },
      );

    const finalCarrier = carrier ?? shipment.carrier;
    const finalTracking = trackingNumber ?? shipment.trackingNumber;
    if (status === 'shipped' && (!finalCarrier || !finalTracking)) {
      const fieldErrors: Record<string, string> = {};
      if (!finalCarrier) fieldErrors.carrier = 'Enter the carrier';
      if (!finalTracking) fieldErrors.trackingNumber = 'Enter the tracking number';
      throw appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });
    }

    const effect = stepEffects[status]!;
    const now = new Date();
    await shipment.update(
      {
        status,
        carrier: finalCarrier,
        trackingNumber: finalTracking,
        [effect.time]: now,
      },
      { transaction },
    );
    if (effect.order) await order.update({ status: effect.order }, { transaction });
    return order.id;
  });
}
