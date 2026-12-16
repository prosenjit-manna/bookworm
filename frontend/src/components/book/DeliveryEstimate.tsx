import { useStoreConfig } from '../../hooks/useStoreConfig';
import { estimatedDeliveryDate, formatShortDate } from '../../utils/format';

/** "Delivery by Mon, 21 Jul", or instant download for eBooks. BR-02, FR-SHP-02 */
interface DeliveryEstimateProps {
  /** eBooks are downloaded instead of delivered. */
  isDigital: boolean;
}

export function DeliveryEstimate({ isDigital }: Readonly<DeliveryEstimateProps>) {
  const { delivery } = useStoreConfig();
  return (
    <p className="text-label text-fg">
      {isDigital ? (
        'Instant download after payment'
      ) : (
        <>
          Delivery by{' '}
          <span className="font-semibold">
            {formatShortDate(estimatedDeliveryDate(delivery.estimateDays))}
          </span>
        </>
      )}
    </p>
  );
}
