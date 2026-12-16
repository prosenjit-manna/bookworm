import { useContext } from 'react';
import { StoreConfigContext } from '../context/StoreConfigContext';

/** Store settings from the `storeConfig` query (tax, delivery, gift points, payment...). */
export function useStoreConfig() {
  const config = useContext(StoreConfigContext);
  if (!config) throw new Error('useStoreConfig must be used inside <StoreConfigProvider>');
  return config;
}
