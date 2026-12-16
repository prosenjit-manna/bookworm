// Loads the public store settings once (`storeConfig` query) and shares them.
// Every rate, threshold and option in the UI comes from here (BRD §17.1, T-3.6).

import { useQuery } from '@apollo/client/react';
import { useMemo, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { StatusScreen } from '../components/ui/StatusScreen';
import { STORE_CONFIG_QUERY, toStoreConfig } from '../graphql/operations/store';
import { StoreConfigContext } from './StoreConfigContext';

interface StoreConfigProviderProps {
  children: ReactNode;
}

export function StoreConfigProvider({ children }: Readonly<StoreConfigProviderProps>) {
  const { data, error, loading, refetch } = useQuery(STORE_CONFIG_QUERY, {
    notifyOnNetworkStatusChange: true,
  });
  const config = useMemo(() => (data ? toStoreConfig(data) : null), [data]);

  if (config) {
    return <StoreConfigContext.Provider value={config}>{children}</StoreConfigContext.Provider>;
  }

  if (loading) {
    return (
      <StatusScreen title="Loading the store…">
        <Spinner size={24} label="Loading the store" />
      </StatusScreen>
    );
  }

  return (
    <StatusScreen
      title="We can’t reach the store right now."
      actions={<Button onClick={() => void refetch()}>Try again</Button>}
    >
      Please check your connection and try again.
      {import.meta.env.DEV && error && (
        <p className="mt-2 text-label text-fg-placeholder">Details: {error.message}</p>
      )}
    </StatusScreen>
  );
}
