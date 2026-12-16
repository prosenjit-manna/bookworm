import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DeleteDialog } from '../../components/admin/DeleteDialog';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import {
  FormDialog,
  serverFieldErrors,
  useFocusFirstError,
  type Errors,
} from '../../components/admin/FormDialog';
import { TextArea, TextInput } from '../../components/admin/FormFields';
import { ImageUpload, type ImageValue } from '../../components/admin/ImageUpload';
import { SearchBox } from '../../components/admin/SearchBox';
import { Button } from '../../components/ui/Button';
import { AddIcon, LaunchIcon } from '../../components/ui/icons';
import {
  ADMIN_CREATE_PUBLISHER_MUTATION,
  ADMIN_CREATE_WRITER_MUTATION,
  ADMIN_DELETE_PUBLISHER_MUTATION,
  ADMIN_DELETE_WRITER_MUTATION,
  ADMIN_PUBLISHERS_QUERY,
  ADMIN_UPDATE_PUBLISHER_MUTATION,
  ADMIN_UPDATE_WRITER_MUTATION,
  ADMIN_WRITERS_QUERY,
  evictBrands,
  type AdminBrandSort,
  type AdminPublisher,
  type AdminWriter,
} from '../../graphql/operations/adminBrands';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';
import { SLUG_PATTERN, slugify } from '../../utils/slug';

type Tab = 'writers' | 'publishers';
type Brand = 'writer' | 'publisher';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;
const NAME_MAX = 150;
const BIO_MAX = 5000;
const WEBSITE_MAX = 255;

// Column headers map to the API's sort options; NAME (A to Z) is the default.
const SORTS: Record<AdminBrandSort, SortState> = {
  name: { key: 'name', direction: 'asc' },
  name_desc: { key: 'name', direction: 'desc' },
  books_low: { key: 'books', direction: 'asc' },
  books_high: { key: 'books', direction: 'desc' },
};
const stateToSort = ({ key, direction }: SortState): AdminBrandSort => {
  const match = Object.entries(SORTS).find(([, s]) => s.key === key && s.direction === direction);
  return (match?.[0] as AdminBrandSort | undefined) ?? 'name';
};

const linkClass =
  'text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

/** Tab, search, sort and page live in the URL, so the back button and links keep them. */
function useListParams() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const pageSize = Number(params.get('size'));
  const list = {
    tab: (params.get('tab') === 'publishers' ? 'publishers' : 'writers') as Tab,
    search: params.get('q') ?? '',
    sort: (sort && sort in SORTS ? sort : 'name') as AdminBrandSort,
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };

  /** Changes some values; any change other than the page goes back to page 1. */
  const update = (changes: Partial<Record<'q' | 'sort' | 'page' | 'size', string>>) =>
    setParams(
      () => {
        // From the URL as it is now (see AdminBooksPage: `prev` can be a render behind).
        const next = new URLSearchParams(globalThis.location.search);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  return { list, update };
}

type ListParams = ReturnType<typeof useListParams>;

/** Variables for adminAuthors / adminPublishers. */
const listVariables = ({ list }: ListParams) => ({
  search: list.search || undefined,
  sort: list.sort.toUpperCase(),
  page: { page: list.page, pageSize: list.pageSize },
});

/** Pagination and sorting props shared by both tables. */
function tableProps(params: ListParams, total: number | undefined, itemLabel: string) {
  const { list, update } = params;
  return {
    sort: SORTS[list.sort],
    onSortChange: (s: SortState) => {
      const next = stateToSort(s);
      update({ sort: next === 'name' ? '' : next });
    },
    pagination:
      total === undefined
        ? undefined
        : {
            page: list.page,
            pageSize: list.pageSize,
            total,
            onPageChange: (p: number) => update({ page: p > 1 ? String(p) : '' }),
            onPageSizeChange: (s: number) =>
              update({ size: s === DEFAULT_PAGE_SIZE ? '' : String(s) }),
            pageSizes: PAGE_SIZES,
            itemLabel,
          },
  };
}

/** A page past the end (an old link, or rows deleted meanwhile) moves to the last page. */
function useLastPageGuard(params: ListParams, totalPages: number | undefined) {
  const lastPage = totalPages ?? 0;
  const pastEnd = lastPage > 0 && params.list.page > lastPage;
  useEffect(() => {
    if (pastEnd) params.update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide
}

/** "3 books" linking to the admin book list searched by the name (writer or publisher). */
function BookCountLink({ name, count }: Readonly<{ name: string; count: number }>) {
  if (count === 0) return <span className="text-fg-secondary">0</span>;
  return (
    <Link
      to={`${routes.adminSection('books')}?q=${encodeURIComponent(name)}`}
      className={linkClass}
    >
      {count}
      <span className="sr-only"> {count === 1 ? 'book' : 'books'}: show in Books</span>
    </Link>
  );
}

function RowActions({
  name,
  onEdit,
  onDelete,
}: Readonly<{ name: string; onEdit: () => void; onDelete: () => void }>) {
  return (
    <span className="flex justify-end gap-4">
      <button type="button" onClick={onEdit} className={linkClass}>
        Edit<span className="sr-only"> “{name}”</span>
      </button>
      <button type="button" onClick={onDelete} className={linkClass}>
        Delete<span className="sr-only"> “{name}”</span>
      </button>
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * Writers & Publishers (T-11.9, FR-ADM-10): two tabs, each a searchable, sortable list with
 * the number of books (hidden ones too). Add and edit in a dialog: writers with name, slug,
 * bio and photo (uploaded through T-11.6), publishers with name, slug and website. Delete
 * works only when no book uses the writer or publisher (BR-10); otherwise the dialog says
 * how many books do and links to them. The shop's My Writers page reads the same data.
 */
export function AdminWritersPage() {
  const params = useListParams();
  const { tab } = params.list;
  const addRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(0); // bumped by "Add …": opens a new, empty form

  const tabs: { id: Tab; label: string }[] = [
    { id: 'writers', label: 'Writers' },
    { id: 'publishers', label: 'Publishers' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Writers & Publishers"
        description="Every writer and publisher, also those without books in the shop. My Writers in the shop lists those with books shoppers can see."
        actions={
          <Button ref={addRef} icon={<AddIcon size={16} />} onClick={() => setAdding((n) => n + 1)}>
            {tab === 'writers' ? 'Add writer' : 'Add publisher'}
          </Button>
        }
      />

      <nav aria-label="Writers or publishers" className="flex border-b border-line-strong">
        {tabs.map((t) => (
          <Link
            key={t.id}
            to={t.id === 'writers' ? '?' : '?tab=publishers'}
            replace
            aria-current={tab === t.id ? 'page' : undefined}
            className={`-mb-px min-h-12 border-b-2 px-4 py-3 text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
              tab === t.id
                ? 'border-interactive font-semibold text-fg'
                : 'border-transparent text-fg-secondary hover:bg-layer-hover hover:text-fg'
            }`}
          >
            {t.label}
          </Link>
        ))}
        <a
          href={routes.writers}
          target="_blank"
          rel="noreferrer"
          className={`ml-auto inline-flex items-center gap-2 self-center px-2 ${linkClass}`}
        >
          My Writers in the shop
          <LaunchIcon size={16} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </nav>

      {tab === 'writers' ? (
        <WritersTab key="writers" params={params} adding={adding} addRef={addRef} />
      ) : (
        <PublishersTab key="publishers" params={params} adding={adding} addRef={addRef} />
      )}
    </div>
  );
}

interface TabProps {
  params: ListParams;
  /** Changes when "Add …" is pressed. */
  adding: number;
  /** Focus goes here after a row is deleted (its own buttons are gone). */
  addRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The add / edit form and the delete dialog of one tab. Each opening gets a new form `key`
 * (fresh values); closing keeps the key, so the dialog closes in place and the browser puts
 * focus back on the button that opened it.
 */
function useDialogs<T>(adding: number) {
  const [form, setForm] = useState<{ key: number; item: T | null; open: boolean }>({
    key: 0,
    item: null,
    open: false,
  });
  const [deleting, setDeleting] = useState<T | null>(null);
  const openForm = (item: T | null) => setForm((f) => ({ key: f.key + 1, item, open: true }));
  // "Add …" in the header: open an empty form (not on mount, also under StrictMode).
  const seenAdding = useRef(adding);
  useEffect(() => {
    if (adding === seenAdding.current) return;
    seenAdding.current = adding;
    openForm(null);
  }, [adding]);
  return {
    form,
    openForm,
    closeForm: () => setForm((f) => ({ ...f, open: false })),
    deleting,
    setDeleting,
  };
}

function WritersTab({ params, adding, addRef }: Readonly<TabProps>) {
  const { list, update } = params;
  const dialogs = useDialogs<AdminWriter>(adding);
  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_WRITERS_QUERY, {
    variables: listVariables(params),
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminAuthors;
  useLastPageGuard(params, result?.pageInfo.totalPages);

  const columns: Column<AdminWriter>[] = [
    {
      key: 'photo',
      header: <span className="sr-only">Photo</span>,
      className: 'w-16',
      cell: (w) =>
        w.photoUrl ? (
          <img src={w.photoUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-layer-selected text-label text-fg"
          >
            {initials(w.name)}
          </span>
        ),
    },
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      rowHeader: true,
      className: 'min-w-48',
      cell: (w) => (
        <span className="flex flex-col">
          <span className="font-semibold text-fg">{w.name}</span>
          <span className="text-label text-fg-secondary">{w.slug}</span>
        </span>
      ),
    },
    {
      key: 'bio',
      header: 'Bio',
      className: 'min-w-56 max-w-md',
      cell: (w) =>
        w.bio ? (
          <span className="line-clamp-2 text-fg-secondary">{w.bio}</span>
        ) : (
          <span className="text-fg-secondary">None yet</span>
        ),
    },
    {
      key: 'books',
      header: 'Books',
      sortable: true,
      align: 'end',
      cell: (w) => <BookCountLink name={w.name} count={w.bookCount} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (w) => (
        <RowActions
          name={w.name}
          onEdit={() => dialogs.openForm(w)}
          onDelete={() => dialogs.setDeleting(w)}
        />
      ),
    },
  ];

  return (
    <>
      <section aria-label="Search writers" className="bg-layer p-4">
        <SearchBox
          label="Search writers by name or slug"
          value={list.search}
          onSearch={(q) => update({ q })}
        />
      </section>
      <DataTable
        caption="Writers"
        columns={columns}
        rows={error ? undefined : result?.items}
        rowKey={(w) => w.id}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={list.search ? 'No writer matches this search.' : 'There are no writers yet.'}
        {...tableProps(params, result?.pageInfo.totalCount, 'writers')}
      />
      <WriterDialog
        key={dialogs.form.key}
        open={dialogs.form.open}
        writer={dialogs.form.item}
        onClose={dialogs.closeForm}
      />
      <BrandDeleteDialog
        brand="writer"
        item={dialogs.deleting}
        onClose={() => dialogs.setDeleting(null)}
        afterDelete={() => addRef.current?.focus()}
      />
    </>
  );
}

function PublishersTab({ params, adding, addRef }: Readonly<TabProps>) {
  const { list, update } = params;
  const dialogs = useDialogs<AdminPublisher>(adding);
  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_PUBLISHERS_QUERY, {
    variables: listVariables(params),
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminPublishers;
  useLastPageGuard(params, result?.pageInfo.totalPages);

  const columns: Column<AdminPublisher>[] = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      rowHeader: true,
      className: 'min-w-48',
      cell: (p) => (
        <span className="flex flex-col">
          <span className="font-semibold text-fg">{p.name}</span>
          <span className="text-label text-fg-secondary">{p.slug}</span>
        </span>
      ),
    },
    {
      key: 'website',
      header: 'Website',
      cell: (p) =>
        p.website ? (
          <a
            href={p.website}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1 ${linkClass}`}
          >
            {p.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            <LaunchIcon size={16} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span className="text-fg-secondary">None</span>
        ),
    },
    {
      key: 'books',
      header: 'Books',
      sortable: true,
      align: 'end',
      cell: (p) => <BookCountLink name={p.name} count={p.bookCount} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (p) => (
        <RowActions
          name={p.name}
          onEdit={() => dialogs.openForm(p)}
          onDelete={() => dialogs.setDeleting(p)}
        />
      ),
    },
  ];

  return (
    <>
      <section aria-label="Search publishers" className="bg-layer p-4">
        <SearchBox
          label="Search publishers by name or slug"
          value={list.search}
          onSearch={(q) => update({ q })}
        />
      </section>
      <DataTable
        caption="Publishers"
        columns={columns}
        rows={error ? undefined : result?.items}
        rowKey={(p) => p.id}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={
          list.search ? 'No publisher matches this search.' : 'There are no publishers yet.'
        }
        {...tableProps(params, result?.pageInfo.totalCount, 'publishers')}
      />
      <PublisherDialog
        key={dialogs.form.key}
        open={dialogs.form.open}
        publisher={dialogs.form.item}
        onClose={dialogs.closeForm}
      />
      <BrandDeleteDialog
        brand="publisher"
        item={dialogs.deleting}
        onClose={() => dialogs.setDeleting(null)}
        afterDelete={() => addRef.current?.focus()}
      />
    </>
  );
}

// ---- Forms --------------------------------------------------------------------------

const nameError = (name: string) => {
  if (!name.trim()) return 'Enter the name';
  if (name.trim().length > NAME_MAX) return `At most ${NAME_MAX} characters`;
  return undefined;
};
const slugError = (slug: string) => {
  if (slug.length > NAME_MAX) return `At most ${NAME_MAX} characters`;
  if (slug && !SLUG_PATTERN.test(slug)) return 'Use lower-case letters, numbers and dashes';
  return undefined;
};

/** Same rule as the API: an http(s) address; "example.com" means https://example.com. */
export function normalizeWebsite(text: string): string | null {
  const value = text.trim();
  if (!value) return null;
  return /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
}
const websiteError = (text: string) => {
  const url = normalizeWebsite(text);
  if (!url) return undefined;
  if (url.length > WEBSITE_MAX) return `At most ${WEBSITE_MAX} characters`;
  try {
    const parsed = new URL(url);
    if (/^https?:$/.test(parsed.protocol) && parsed.hostname.includes('.')) return undefined;
  } catch {
    // falls through to the message
  }
  return 'Enter a web address, e.g. https://example.com';
};

/** Add or edit a writer: name, slug, bio and photo (T-11.9, FR-ADM-10). */
function WriterDialog({
  open,
  writer,
  onClose,
}: Readonly<{ open: boolean; writer: AdminWriter | null; onClose: () => void }>) {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const savedPhoto: ImageValue | null = writer?.photoUrl
    ? { path: writer.photoUrl, url: writer.photoUrl }
    : null;
  const [name, setName] = useState(writer?.name ?? '');
  const [slug, setSlug] = useState(writer?.slug ?? '');
  // On add, the slug follows the name until the admin types one.
  const [slugEdited, setSlugEdited] = useState(Boolean(writer));
  const [bio, setBio] = useState(writer?.bio ?? '');
  const [photo, setPhoto] = useState<ImageValue | null>(savedPhoto);
  const [uploads, setUploads] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(ADMIN_CREATE_WRITER_MUTATION, { update: evictBrands });
  const [edit, edited] = useMutation(ADMIN_UPDATE_WRITER_MUTATION, { update: evictBrands });
  const saving = created.loading || edited.loading;
  const shownSlug = slugEdited ? slug : slugify(name, { fallback: 'writer', max: 140 });

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    const next: Errors = {
      name: nameError(name),
      slug: slugError(shownSlug.trim()),
      bio:
        bio.trim().length > BIO_MAX
          ? `At most ${BIO_MAX.toLocaleString('en-IN')} characters`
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
      // Empty on add: the server makes it from the name (and makes it unique).
      slug: slugEdited ? shownSlug.trim() || null : null,
      bio: bio.trim() || null,
      photo: photo?.path ?? null,
    };
    try {
      if (writer) {
        await edit({ variables: { id: writer.id, input } });
        showToast({ message: `Changes to “${input.name}” saved.` });
      } else {
        await create({ variables: { input } });
        showToast({ message: `Writer “${input.name}” added.` });
      }
      onClose();
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else setFormError(apiErrorMessage(e, 'The writer could not be saved. Please try again.'));
    }
  };

  return (
    <FormDialog
      open={open}
      title={writer ? 'Edit writer' : 'Add writer'}
      saveLabel={writer ? 'Save changes' : 'Add writer'}
      saving={saving}
      busy={uploads > 0}
      formError={formError}
      onSubmit={() => void submit()}
      onClose={onClose}
      formRef={formRef}
    >
      <TextInput
        label="Name"
        required
        maxLength={NAME_MAX}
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
        maxLength={NAME_MAX}
        autoComplete="off"
        value={shownSlug}
        error={errors.slug}
        hint={
          writer
            ? 'Used in shop links. Changing it breaks links shared before.'
            : 'Made from the name; edit it if you like. Used in shop links.'
        }
        onChange={(e) => {
          setSlug(e.target.value);
          setSlugEdited(true);
          clear('slug');
        }}
      />
      <TextArea
        label="Bio"
        maxLength={BIO_MAX}
        rows={5}
        value={bio}
        error={errors.bio}
        hint="Shown under “About the writer” on the book page."
        onChange={(e) => {
          setBio(e.target.value);
          clear('bio');
        }}
      />
      <ImageUpload
        label="Photo"
        kind="author"
        removable
        value={photo}
        saved={writer ? savedPhoto : null}
        error={errors.photo}
        hint="Optional. A square JPEG, PNG or WebP, at most 2 MB."
        onChange={(v) => {
          setPhoto(v);
          clear('photo');
        }}
        onBusyChange={(b) => setUploads((n) => n + (b ? 1 : -1))}
      />
    </FormDialog>
  );
}

/** Add or edit a publisher: name, slug and website (T-11.9, FR-ADM-10). */
function PublisherDialog({
  open,
  publisher,
  onClose,
}: Readonly<{ open: boolean; publisher: AdminPublisher | null; onClose: () => void }>) {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const [name, setName] = useState(publisher?.name ?? '');
  const [slug, setSlug] = useState(publisher?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(publisher));
  const [website, setWebsite] = useState(publisher?.website ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(ADMIN_CREATE_PUBLISHER_MUTATION, { update: evictBrands });
  const [edit, edited] = useMutation(ADMIN_UPDATE_PUBLISHER_MUTATION, { update: evictBrands });
  const saving = created.loading || edited.loading;
  const shownSlug = slugEdited ? slug : slugify(name, { fallback: 'publisher', max: 140 });

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    const next: Errors = {
      name: nameError(name),
      slug: slugError(shownSlug.trim()),
      website: websiteError(website),
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      setFormError(undefined);
      focusErrors();
      return;
    }
    const input = {
      name: name.trim(),
      slug: slugEdited ? shownSlug.trim() || null : null,
      website: normalizeWebsite(website),
    };
    try {
      if (publisher) {
        await edit({ variables: { id: publisher.id, input } });
        showToast({ message: `Changes to “${input.name}” saved.` });
      } else {
        await create({ variables: { input } });
        showToast({ message: `Publisher “${input.name}” added.` });
      }
      onClose();
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else
        setFormError(apiErrorMessage(e, 'The publisher could not be saved. Please try again.'));
    }
  };

  return (
    <FormDialog
      open={open}
      title={publisher ? 'Edit publisher' : 'Add publisher'}
      saveLabel={publisher ? 'Save changes' : 'Add publisher'}
      saving={saving}
      formError={formError}
      onSubmit={() => void submit()}
      onClose={onClose}
      formRef={formRef}
    >
      <TextInput
        label="Name"
        required
        maxLength={NAME_MAX}
        autoComplete="off"
        value={name}
        error={errors.name}
        hint="Each publisher needs its own name."
        onChange={(e) => {
          setName(e.target.value);
          clear('name');
        }}
      />
      <TextInput
        label="Slug"
        maxLength={NAME_MAX}
        autoComplete="off"
        value={shownSlug}
        error={errors.slug}
        hint={
          publisher
            ? 'Used in shop links. Changing it breaks links shared before.'
            : 'Made from the name; edit it if you like. Used in shop links.'
        }
        onChange={(e) => {
          setSlug(e.target.value);
          setSlugEdited(true);
          clear('slug');
        }}
      />
      <TextInput
        label="Website"
        type="url"
        inputMode="url"
        maxLength={WEBSITE_MAX}
        autoComplete="off"
        value={website}
        error={errors.website}
        hint="Optional, e.g. https://example.com"
        onChange={(e) => {
          setWebsite(e.target.value);
          clear('website');
        }}
      />
    </FormDialog>
  );
}

// ---- Delete -------------------------------------------------------------------------

interface BrandDeleteDialogProps {
  brand: Brand;
  item: { id: string; name: string; bookCount: number } | null;
  onClose: () => void;
  afterDelete: () => void;
}

/**
 * Delete a writer or publisher (FR-ADM-10, BR-10). One that books use (hidden ones too)
 * cannot be deleted: the dialog says how many books and links to them instead.
 */
function BrandDeleteDialog({
  brand,
  item,
  onClose,
  afterDelete,
}: Readonly<BrandDeleteDialogProps>) {
  const [deleteWriter] = useMutation(ADMIN_DELETE_WRITER_MUTATION, { update: evictBrands });
  const [deletePublisher] = useMutation(ADMIN_DELETE_PUBLISHER_MUTATION, { update: evictBrands });
  return (
    <DeleteDialog
      noun={brand}
      item={item}
      blockedReason={(b) =>
        b.bookCount > 0
          ? `${pluralize(b.bookCount, 'book')} ${b.bookCount === 1 ? 'uses' : 'use'} this ${brand} (hidden books count too). Move ${b.bookCount === 1 ? 'it' : 'them'} to another ${brand} in the book form first; then you can delete this one.`
          : undefined
      }
      blockedExtra={(b) => (
        <p>
          <Link
            to={`${routes.adminSection('books')}?q=${encodeURIComponent(b.name)}`}
            className={linkClass}
          >
            Show the books of “{b.name}”
          </Link>
        </p>
      )}
      confirmMessage={`No book uses this ${brand}. Deleting removes it for good; this cannot be undone.`}
      onDelete={(b) =>
        brand === 'writer'
          ? deleteWriter({ variables: { id: b.id } })
          : deletePublisher({ variables: { id: b.id } })
      }
      onClose={onClose}
      afterDelete={afterDelete}
    />
  );
}
