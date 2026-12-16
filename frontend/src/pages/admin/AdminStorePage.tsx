import { useMutation, useQuery } from '@apollo/client/react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column } from '../../components/admin/DataTable';
import {
  FormDialog,
  serverFieldErrors,
  useFocusFirstError,
  type Errors,
} from '../../components/admin/FormDialog';
import { TextArea, TextInput } from '../../components/admin/FormFields';
import { ActiveBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { StoreAdminOffNotice } from '../../components/admin/StoreAdminOffNotice';
import { StoreDialog } from '../../components/admin/StoreDialog';
import { Button } from '../../components/ui/Button';
import { AddIcon, ChevronLeftIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  POLICY_CONTENT_MAX,
  POLICY_TYPES,
  SET_POLICY_ACTIVE_MUTATION,
  STORE_NAME_MAX,
  STORE_QUERY,
  UPSERT_POLICY_MUTATION,
  audienceOf,
  evictPolicies,
  policyLabel,
  roleLabel,
  toAdminStore,
  type AdminStore,
  type AdminStoreCatalog,
  type AdminStorePolicy,
  type PolicyType,
} from '../../graphql/operations/adminStore';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorMessage } from '../../utils/apiError';
import { routes } from '../../utils/routes';

const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

function BackLink() {
  return (
    <Link
      to={routes.adminSection('store')}
      className={`inline-flex items-center gap-1 self-start text-body ${linkClass}`}
    >
      <ChevronLeftIcon size={16} />
      All stores
    </Link>
  );
}

/** Numbers in a policy come from the config file; the text should say the same. */
const policyNote: Partial<Record<PolicyType, (c: ReturnType<typeof useStoreConfig>) => string>> = {
  cancellation: (c) =>
    `The cancel window the shop applies is ${c.cancelWindowHours} hours (store.config.json).`,
  shipping: (c) =>
    `The shop charges ₹${c.delivery.charge} below ₹${c.delivery.freeAbove} and promises ${c.delivery.estimateDays} days (store.config.json).`,
};

/** Write or edit the text of one policy type (FR-STR-03). Saving also shows a hidden one. */
function PolicyDialog({
  open,
  storeId,
  type,
  policy,
  onClose,
}: Readonly<{
  open: boolean;
  storeId: string;
  type: PolicyType;
  policy?: AdminStorePolicy;
  onClose: () => void;
}>) {
  const { showToast } = useToast();
  const config = useStoreConfig();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const [title, setTitle] = useState(policy?.title ?? `${policyLabel[type]} policy`);
  const [content, setContent] = useState(policy?.content ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [save, { loading }] = useMutation(UPSERT_POLICY_MUTATION, { update: evictPolicies });

  const submit = async () => {
    const next: Errors = {
      title: !title.trim()
        ? 'Enter the title'
        : title.trim().length > STORE_NAME_MAX
          ? `At most ${STORE_NAME_MAX} characters`
          : undefined,
      content: content.trim() ? undefined : 'Enter the policy text',
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(undefined);
      focusErrors();
      return;
    }
    try {
      await save({
        variables: {
          input: {
            storeId,
            type: type.toUpperCase(),
            title: title.trim(),
            content: content.trim(),
          },
        },
      });
      showToast({ message: `${policyLabel[type]} policy saved and shown.` });
      onClose();
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else setFormError(apiErrorMessage(e, 'The policy could not be saved. Please try again.'));
    }
  };

  const note = policyNote[type]?.(config);
  return (
    <FormDialog
      open={open}
      title={`${policy ? 'Edit' : 'Write'} ${policyLabel[type].toLowerCase()} policy`}
      saveLabel="Save policy"
      saving={loading}
      formError={formError}
      onSubmit={() => void submit()}
      onClose={onClose}
      formRef={formRef}
    >
      <TextInput
        label="Title"
        required
        maxLength={STORE_NAME_MAX}
        autoComplete="off"
        value={title}
        error={errors.title}
        onChange={(e) => {
          setTitle(e.target.value);
          setErrors((x) => ({ ...x, title: undefined }));
        }}
      />
      <TextArea
        label="Text"
        required
        rows={10}
        maxLength={POLICY_CONTENT_MAX}
        value={content}
        error={errors.content}
        hint={
          note
            ? `Plain text. ${note} Keep the text in step.`
            : 'Plain text; blank lines separate paragraphs.'
        }
        onChange={(e) => {
          setContent(e.target.value);
          setErrors((x) => ({ ...x, content: undefined }));
        }}
      />
    </FormDialog>
  );
}

/** Hide or show a written policy in the public list. */
function PolicyActiveButton({ policy }: Readonly<{ policy: AdminStorePolicy }>) {
  const { showToast } = useToast();
  const [setActive, { loading }] = useMutation(SET_POLICY_ACTIVE_MUTATION, {
    update: evictPolicies,
  });
  const label = policyLabel[policy.type];
  return (
    <Button
      variant="secondary"
      loading={loading}
      onClick={() =>
        void setActive({ variables: { id: policy.id, active: !policy.isActive } }).then(
          () =>
            showToast({
              message: policy.isActive
                ? `${label} policy hidden. It is no longer in the shop’s policy list.`
                : `${label} policy shown again.`,
            }),
          (e: unknown) =>
            showToast({
              tone: 'error',
              message: apiErrorMessage(e, 'The policy could not be changed. Please try again.'),
            }),
        )
      }
    >
      {policy.isActive ? 'Hide' : 'Show'}
      <span className="sr-only"> {label.toLowerCase()} policy</span>
    </Button>
  );
}

function Policies({ store }: Readonly<{ store: AdminStore }>) {
  const [dialog, setDialog] = useState<{ open: boolean; key: number; type: PolicyType }>({
    open: false,
    key: 0,
    type: 'cancellation',
  });
  const byType = new Map(store.policies.map((p) => [p.type, p]));
  const open = (type: PolicyType) => setDialog((d) => ({ open: true, key: d.key + 1, type }));

  return (
    <section aria-labelledby="store-policies" className="flex flex-col gap-4 bg-layer p-4">
      <div className="flex flex-col gap-1">
        <h2 id="store-policies" className="text-heading text-fg">
          Policies
        </h2>
        <p className="text-label text-fg-secondary">
          Texts for customers, one per kind (FR-STR-03). The rules themselves (cancel window,
          delivery charges) come from store.config.json.
        </p>
      </div>
      <ul className="grid gap-4 lg:grid-cols-2">
        {POLICY_TYPES.map((type) => {
          const policy = byType.get(type);
          return (
            <li key={type} className="flex flex-col gap-3 border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-body-lg font-semibold text-fg">{policyLabel[type]}</h3>
                {policy ? (
                  <StatusBadge
                    label={policy.isActive ? 'Shown' : 'Hidden'}
                    tone={policy.isActive ? 'success' : 'neutral'}
                  />
                ) : (
                  <StatusBadge label="Not written" tone="neutral" />
                )}
              </div>
              {policy ? (
                <div className="flex flex-col gap-1">
                  <p className="text-body text-fg">{policy.title}</p>
                  <p className="line-clamp-3 text-label whitespace-pre-line text-fg-secondary">
                    {policy.content}
                  </p>
                </div>
              ) : (
                <p className="text-body text-fg-secondary">No text yet.</p>
              )}
              <div className="mt-auto flex flex-wrap gap-2">
                <Button variant={policy ? 'secondary' : 'primary'} onClick={() => open(type)}>
                  {policy ? 'Edit' : 'Write'}
                  <span className="sr-only"> {policyLabel[type].toLowerCase()} policy</span>
                </Button>
                {policy && <PolicyActiveButton policy={policy} />}
              </div>
            </li>
          );
        })}
      </ul>
      <PolicyDialog
        key={dialog.key}
        open={dialog.open}
        storeId={store.id}
        type={dialog.type}
        policy={byType.get(dialog.type)}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
      />
    </section>
  );
}

function StoreDetail() {
  const { storeId = '' } = useParams();
  const [editing, setEditing] = useState({ open: false, key: 0 });
  const { data, error, refetch } = useQuery(STORE_QUERY, {
    variables: { id: storeId },
    fetchPolicy: 'cache-and-network',
  });

  if (data?.store === null || apiErrorCode(error) === 'BAD_USER_INPUT') {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that store.</h1>
        <p className="text-body text-fg-secondary">Open it from the store list.</p>
      </div>
    );
  }
  if (!data?.store) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <QueryFallback label="the store" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const store = toAdminStore(data.store);
  const catalogColumns: Column<AdminStoreCatalog>[] = [
    {
      key: 'name',
      header: 'Catalog',
      rowHeader: true,
      className: 'min-w-44',
      cell: (c) => (
        <span className="flex flex-col items-start gap-1">
          <Link to={routes.adminCatalog(store.id, c.id)} className={`font-semibold ${linkClass}`}>
            {c.name}
          </Link>
          <span className="text-label text-fg-secondary">{c.slug}</span>
        </span>
      ),
    },
    {
      key: 'roles',
      header: 'Seen by',
      className: 'min-w-44',
      cell: (c) => (
        <span className="flex flex-col">
          <span>{audienceOf(c.visibleTo)}</span>
          <span className="text-label text-fg-secondary">
            {c.visibleTo.map((r) => roleLabel[r]).join(', ')}
          </span>
        </span>
      ),
    },
    { key: 'books', header: 'Books', align: 'end', cell: (c) => c.bookCount },
    { key: 'status', header: 'Status', cell: (c) => <ActiveBadge active={c.isActive} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <BackLink />
      <AdminPageHeader
        title={store.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ActiveBadge active={store.isActive} />
            <span>{store.slug}</span>
          </span>
        }
        actions={
          <Button
            variant="secondary"
            onClick={() => setEditing((d) => ({ open: true, key: d.key + 1 }))}
          >
            Edit store
          </Button>
        }
      />
      {!store.isActive && (
        <p className="border-l-4 border-interactive bg-layer px-4 py-3 text-body text-fg">
          This store is inactive: its catalogs show no books in the shop and its policies are
          hidden.
        </p>
      )}

      <DataTable
        caption="Catalogs"
        showCaption
        toolbar={
          <Link
            to={routes.adminNewCatalog(store.id)}
            className="inline-flex min-h-12 items-center gap-8 bg-primary px-4 text-body text-fg-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Add catalog
            <AddIcon size={16} />
          </Link>
        }
        columns={catalogColumns}
        rows={store.catalogs}
        rowKey={(c) => c.id}
        emptyMessage="No catalogs yet: the shop shows no books from this store."
      />
      <p className="-mt-4 text-label text-fg-secondary">
        A shopper sees a book when it is in an active catalog that their role sees (FR-CAT-05).
      </p>

      <Policies store={store} />

      <StoreDialog
        key={editing.key}
        open={editing.open}
        store={store}
        onClose={() => setEditing((d) => ({ ...d, open: false }))}
      />
    </div>
  );
}

/** One store (T-11.17, FR-ADM-17): edit it, its catalogs and its policies. */
export function AdminStorePage() {
  const config = useStoreConfig();
  if (!config.features.storeAdmin)
    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        <StoreAdminOffNotice />
      </div>
    );
  return <StoreDetail />;
}
