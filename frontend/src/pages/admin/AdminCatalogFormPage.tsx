import { useMutation, useQuery } from '@apollo/client/react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { BookPicker } from '../../components/admin/BookPicker';
import {
  serverFieldErrors,
  useFocusFirstError,
  type Errors,
} from '../../components/admin/FormDialog';
import { TextInput } from '../../components/admin/FormFields';
import { ActiveBadge } from '../../components/admin/StatusBadge';
import { StoreAdminOffNotice } from '../../components/admin/StoreAdminOffNotice';
import { slugError } from '../../components/admin/StoreDialog';
import { Button } from '../../components/ui/Button';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  CATALOG_BOOKS_MAX,
  CATALOG_QUERY,
  CATALOG_ROLES,
  CREATE_CATALOG_MUTATION,
  STORE_NAME_MAX,
  STORE_QUERY,
  UPDATE_CATALOG_MUTATION,
  audienceOf,
  evictStoreAdmin,
  roleHint,
  roleLabel,
  toCatalogDetail,
  type AdminCatalogDetail,
  type CatalogBook,
  type CatalogRole,
} from '../../graphql/operations/adminStore';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { slugify } from '../../utils/slug';
import { routes } from '../../utils/routes';

const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

function BackLink({ storeId, storeName }: Readonly<{ storeId: string; storeName?: string }>) {
  return (
    <Link
      to={routes.adminStore(storeId)}
      className={`inline-flex items-center gap-1 self-start text-body ${linkClass}`}
    >
      <ChevronLeftIcon size={16} />
      {storeName ? `Back to ${storeName}` : 'Back to the store'}
    </Link>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: Readonly<{ id: string; title: string; description?: ReactNode; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 bg-layer p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-heading text-fg">
          {title}
        </h2>
        {description && <p className="text-label text-fg-secondary">{description}</p>}
      </div>
      {children}
    </section>
  );
}

interface CatalogFormProps {
  storeId: string;
  catalog?: AdminCatalogDetail;
}

/** Name, slug, active, the roles that see it and its books (FR-STR-02, FR-CAT-05). */
function CatalogForm({ storeId, catalog }: Readonly<CatalogFormProps>) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const [name, setName] = useState(catalog?.name ?? '');
  const [slug, setSlug] = useState(catalog?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(catalog));
  const [isActive, setIsActive] = useState(catalog?.isActive ?? true);
  const [roles, setRoles] = useState<CatalogRole[]>(catalog?.visibleTo ?? ['customer', 'admin']);
  const [books, setBooks] = useState<CatalogBook[]>(catalog?.books ?? []);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(CREATE_CATALOG_MUTATION, { update: evictStoreAdmin });
  const [edit, edited] = useMutation(UPDATE_CATALOG_MUTATION, { update: evictStoreAdmin });
  const saving = created.loading || edited.loading;
  const shownSlug = slugEdited ? slug : slugify(name, { fallback: 'catalog', max: STORE_NAME_MAX });

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const removed = catalog ? catalog.books.filter((b) => !books.some((x) => x.id === b.id)) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next: Errors = {
      name: !name.trim()
        ? 'Enter the name'
        : name.trim().length > STORE_NAME_MAX
          ? `At most ${STORE_NAME_MAX} characters`
          : undefined,
      slug: slugError(shownSlug.trim()),
      visibleTo: roles.length ? undefined : 'Choose at least one role',
      bookIds:
        books.length > CATALOG_BOOKS_MAX
          ? `At most ${CATALOG_BOOKS_MAX.toLocaleString('en-IN')} books`
          : undefined,
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(undefined);
      focusErrors();
      return;
    }
    const input = {
      name: name.trim(),
      slug: shownSlug.trim(),
      visibleTo: CATALOG_ROLES.filter((r) => roles.includes(r)).map((r) => r.toUpperCase()),
      bookIds: books.map((b) => b.id),
    };
    try {
      if (catalog) {
        await edit({ variables: { id: catalog.id, input: { ...input, isActive } } });
        showToast({ message: `Changes to “${input.name}” saved. The shop follows at once.` });
      } else {
        await create({ variables: { input: { ...input, storeId } } });
        showToast({
          message: `Catalog “${input.name}” added with ${pluralize(books.length, 'book')}.`,
        });
      }
      void navigate(routes.adminStore(storeId));
    } catch (err) {
      const fieldErrors = serverFieldErrors(err);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else
        setFormError(apiErrorMessage(err, 'The catalog could not be saved. Please try again.'));
    }
  };

  const audience = isActive ? audienceOf(roles) : 'Nobody (the catalog is inactive)';

  return (
    <form ref={formRef} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-6">
      <Section id="catalog-details" title="Details">
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label="Name"
            required
            maxLength={STORE_NAME_MAX}
            autoComplete="off"
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value);
              clear('name');
            }}
          />
          <TextInput
            label="Slug"
            required
            maxLength={STORE_NAME_MAX}
            autoComplete="off"
            value={shownSlug}
            error={errors.slug}
            hint={catalog ? 'Unique in this store.' : 'Made from the name; edit it if you like.'}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugEdited(true);
              clear('slug');
            }}
          />
        </div>
        {catalog && (
          <div className="flex flex-col gap-1">
            <label className="flex min-h-10 items-center gap-3 text-body text-fg">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-5 w-5 accent-interactive"
              />
              Active
            </label>
            <p className="text-label text-fg-secondary">
              An inactive catalog shows none of its books; they stay in it.
            </p>
          </div>
        )}
      </Section>

      <Section
        id="catalog-roles"
        title="Who sees it"
        description="A shopper sees a book when it is in an active catalog that their role sees."
      >
        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={errors.visibleTo ? 'catalog-roles-error' : undefined}
          data-invalid={errors.visibleTo ? 'true' : undefined}
        >
          <legend className="mb-2 text-label text-fg-secondary">
            Roles <span className="text-error">*</span>
          </legend>
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {CATALOG_ROLES.map((role) => (
              <label key={role} className="flex min-h-10 items-start gap-3 text-body text-fg">
                <input
                  type="checkbox"
                  checked={roles.includes(role)}
                  aria-invalid={errors.visibleTo ? true : undefined}
                  onChange={(e) => {
                    setRoles((r) =>
                      e.target.checked ? [...r, role] : r.filter((x) => x !== role),
                    );
                    clear('visibleTo');
                  }}
                  className="mt-0.5 h-5 w-5 accent-interactive"
                />
                <span className="flex flex-col">
                  {roleLabel[role]}
                  <span className="text-label text-fg-secondary">{roleHint[role]}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.visibleTo && (
            <p id="catalog-roles-error" className="text-label text-error">
              {errors.visibleTo}
            </p>
          )}
        </fieldset>
        <p className="text-body text-fg">
          Seen by: <span className="font-semibold">{audience}</span>
        </p>
      </Section>

      <Section
        id="catalog-books"
        title={`Books (${books.length})`}
        description="Hidden books stay hidden in the shop even when a catalog has them."
      >
        <BookPicker
          value={books}
          onChange={(b) => {
            setBooks(b);
            clear('bookIds');
          }}
          error={errors.bookIds}
          max={CATALOG_BOOKS_MAX}
        />
        {removed.length > 0 && (
          <p className="border-l-4 border-interactive bg-background px-4 py-3 text-body text-fg">
            {pluralize(removed.length, 'book')} will leave this catalog:{' '}
            {removed
              .slice(0, 5)
              .map((b) => b.title)
              .join(', ')}
            {removed.length > 5 ? ` and ${removed.length - 5} more` : ''}. Shoppers who see them
            through no other active catalog will no longer find them.
          </p>
        )}
      </Section>

      <div className="flex flex-col gap-4 bg-layer p-4 md:p-6">
        {formError && (
          <p
            role="alert"
            className="border-l-4 border-error bg-background px-4 py-3 text-body text-fg"
          >
            {formError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={saving}>
            {catalog ? 'Save changes' : 'Add catalog'}
          </Button>
          <Link
            to={routes.adminStore(storeId)}
            className={`inline-flex min-h-12 items-center px-4 text-body ${linkClass}`}
          >
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}

function NotFound({ storeId, what }: Readonly<{ storeId: string; what: string }>) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink storeId={storeId} />
      <h1 className="text-heading-lg font-light text-fg">We couldn’t find that {what}.</h1>
      <p className="text-body text-fg-secondary">Open it from the store page.</p>
    </div>
  );
}

function NewCatalog() {
  const { storeId = '' } = useParams();
  const { data, error, refetch } = useQuery(STORE_QUERY, {
    variables: { id: storeId },
    fetchPolicy: 'cache-first',
  });
  if (data?.store === null || apiErrorCode(error) === 'BAD_USER_INPUT')
    return <NotFound storeId={storeId} what="store" />;
  if (!data?.store)
    return (
      <div className="flex flex-col gap-4">
        <BackLink storeId={storeId} />
        <QueryFallback label="the store" error={error} onRetry={() => void refetch()} />
      </div>
    );
  return (
    <div className="flex flex-col gap-6">
      <BackLink storeId={storeId} storeName={data.store.name} />
      <AdminPageHeader
        title="Add catalog"
        description={`In ${data.store.name}. Fields marked * are required. The catalog is active as soon as it is added.`}
      />
      <CatalogForm storeId={storeId} />
    </div>
  );
}

function EditCatalog() {
  const { storeId = '', catalogId = '' } = useParams();
  const { data, error, refetch } = useQuery(CATALOG_QUERY, {
    variables: { id: catalogId },
    fetchPolicy: 'cache-and-network',
  });
  if (
    data?.catalog === null ||
    apiErrorCode(error) === 'BAD_USER_INPUT' ||
    (data?.catalog && data.catalog.store.id !== storeId)
  )
    return <NotFound storeId={storeId} what="catalog" />;
  if (!data?.catalog)
    return (
      <div className="flex flex-col gap-4">
        <BackLink storeId={storeId} />
        <QueryFallback label="the catalog" error={error} onRetry={() => void refetch()} />
      </div>
    );
  const catalog = toCatalogDetail(data.catalog);
  return (
    <div className="flex flex-col gap-6">
      <BackLink storeId={storeId} storeName={catalog.store.name} />
      <AdminPageHeader
        title={catalog.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ActiveBadge active={catalog.isActive} />
            <span>
              {pluralize(catalog.bookCount, 'book')}, seen by {audienceOf(catalog.visibleTo)}.
            </span>
          </span>
        }
      />
      <CatalogForm key={catalog.id} storeId={storeId} catalog={catalog} />
    </div>
  );
}

/** Add a catalog to a store (T-11.17, FR-STR-02, FR-CAT-05). */
export function AdminNewCatalogPage() {
  const { storeId = '' } = useParams();
  if (!useStoreConfig().features.storeAdmin)
    return (
      <div className="flex flex-col gap-6">
        <BackLink storeId={storeId} />
        <StoreAdminOffNotice />
      </div>
    );
  return <NewCatalog />;
}

/** Edit a catalog: details, roles and books (T-11.17, FR-ADM-17, FR-CAT-05). */
export function AdminEditCatalogPage() {
  const { storeId = '' } = useParams();
  if (!useStoreConfig().features.storeAdmin)
    return (
      <div className="flex flex-col gap-6">
        <BackLink storeId={storeId} />
        <StoreAdminOffNotice />
      </div>
    );
  return <EditCatalog />;
}
