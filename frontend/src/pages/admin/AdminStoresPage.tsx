import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column } from '../../components/admin/DataTable';
import { ActiveBadge } from '../../components/admin/StatusBadge';
import { StoreAdminOffNotice } from '../../components/admin/StoreAdminOffNotice';
import { StoreDialog } from '../../components/admin/StoreDialog';
import { Button } from '../../components/ui/Button';
import { AddIcon } from '../../components/ui/icons';
import { STORES_QUERY, toAdminStore, type AdminStore } from '../../graphql/operations/adminStore';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';

const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

const description =
  'Stores, their catalogs (which books each role sees in the shop) and their policy texts.';

/** The store list (T-11.17, FR-ADM-17, FR-STR-01): open one for its catalogs and policies. */
function StoreList() {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState({ open: false, key: 0 });
  const { data, previousData, loading, error, refetch } = useQuery(STORES_QUERY, {
    fetchPolicy: 'cache-and-network',
  });
  const stores = (data ?? previousData)?.stores.map(toAdminStore);

  const columns: Column<AdminStore>[] = [
    {
      key: 'name',
      header: 'Store',
      rowHeader: true,
      className: 'min-w-48',
      cell: (s) => (
        <span className="flex flex-col items-start gap-1">
          <Link to={routes.adminStore(s.id)} className={`font-semibold ${linkClass}`}>
            {s.name}
          </Link>
          <span className="text-label text-fg-secondary">{s.slug}</span>
        </span>
      ),
    },
    {
      key: 'catalogs',
      header: 'Catalogs',
      className: 'min-w-48',
      cell: (s) =>
        s.catalogs.length ? (
          <span className="flex flex-col">
            <span>{pluralize(s.catalogs.length, 'catalog')}</span>
            <span className="text-label text-fg-secondary">
              {s.catalogs.map((c) => c.name).join(', ')}
            </span>
          </span>
        ) : (
          <span className="text-fg-secondary">None yet</span>
        ),
    },
    {
      key: 'policies',
      header: 'Policies',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (s) => `${s.policies.filter((p) => p.isActive).length} shown`,
    },
    { key: 'status', header: 'Status', cell: (s) => <ActiveBadge active={s.isActive} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Store"
        description={description}
        actions={
          <Button
            icon={<AddIcon size={16} />}
            onClick={() => setDialog((d) => ({ open: true, key: d.key + 1 }))}
          >
            Add store
          </Button>
        }
      />
      <DataTable
        caption="Stores"
        columns={columns}
        rows={error ? undefined : stores}
        rowKey={(s) => s.id}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage="There are no stores yet. Add one to start."
      />
      <StoreDialog
        key={dialog.key}
        open={dialog.open}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onCreated={(id) => void navigate(routes.adminStore(id))}
      />
    </div>
  );
}

/** Store section home: the list, or a notice while store administration is off. */
export function AdminStoresPage() {
  const config = useStoreConfig();
  if (!config.features.storeAdmin)
    return (
      <div className="flex flex-col gap-6">
        <AdminPageHeader title="Store" description={description} />
        <StoreAdminOffNotice />
      </div>
    );
  return <StoreList />;
}
