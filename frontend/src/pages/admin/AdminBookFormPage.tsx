import { useMutation, useQuery } from '@apollo/client/react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { BookActiveButton } from '../../components/admin/BookActiveButton';
import { Select, TextArea, TextInput } from '../../components/admin/FormFields';
import { ImageUpload } from '../../components/admin/ImageUpload';
import { MultiSelect } from '../../components/admin/MultiSelect';
import { ActiveBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { Button } from '../../components/ui/Button';
import { ChevronLeftIcon, LaunchIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_BOOK_OPTIONS_QUERY,
  ADMIN_BOOK_QUERY,
  ADMIN_CREATE_BOOK_MUTATION,
  ADMIN_UPDATE_BOOK_MUTATION,
  audienceLabel,
  bookAudience,
  evictCatalogue,
  toAdminBookDetail,
  toBookFormOptions,
  toBookInput,
  type AdminBookDetail,
  type BookFormOptions,
  type BookFormValues,
} from '../../graphql/operations/adminBooks';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorDetail, apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';
import { SLUG_PATTERN, slugify } from '../../utils/slug';

type Field = keyof BookFormValues;
type Errors = Partial<Record<Field, string>>;

const SHORT_MAX = 300;
const DESCRIPTION_MAX = 20000;

/** ISBN-10 or ISBN-13 with a correct check digit (hyphens and spaces allowed). */
function isValidIsbn(value: string): boolean {
  const s = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s))
    return [...s].reduce((t, ch, i) => t + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0) % 11 === 0;
  if (/^97[89]\d{10}$/.test(s))
    return [...s].reduce((t, ch, i) => t + Number(ch) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  return false;
}

/** The form's own checks, the same rules as the API (it checks again). */
function validate(v: BookFormValues): Errors {
  const e: Errors = {};
  if (!v.title.trim()) e.title = 'Enter the title';
  if (v.slug.trim() && !SLUG_PATTERN.test(v.slug.trim()))
    e.slug = 'Use lower-case letters, numbers and dashes';
  if (!v.shortDescription.trim()) e.shortDescription = 'Enter a short description';
  if (v.isbn.trim() && !isValidIsbn(v.isbn))
    e.isbn = 'Not a valid ISBN-10 or ISBN-13 (check the digits)';
  if (!v.authorId) e.authorId = 'Choose a writer';
  if (!v.formatCode) e.formatCode = 'Choose a format';
  if (!v.languageCode) e.languageCode = 'Choose a language';
  if (v.categoryIds.length === 0) e.categoryIds = 'Choose at least one category';
  else if (v.categoryIds.length > 10) e.categoryIds = 'At most 10 categories';
  if (!v.primaryCategoryId) e.primaryCategoryId = 'Choose the primary category';
  const price = v.price.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(price)) e.price = 'Enter a price like 349 or 349.50';
  else if (Number(price) <= 0) e.price = 'The price must be more than 0';
  if (!/^\d{1,7}$/.test(v.stockQty.trim()) || Number(v.stockQty) > 1_000_000)
    e.stockQty = 'Enter a whole number from 0';
  if (!v.coverFront) e.coverFront = 'Upload a front cover (JPEG, PNG or WebP)';
  if (v.catalogIds.length === 0)
    e.catalogIds = 'Choose at least one catalog, or the book will not show in the shop';
  return e;
}

/** API field errors ("input.price") on the form's fields; the rest as one message. */
function serverErrors(error: unknown): { fields: Errors; other?: string } {
  const raw = (apiErrorDetail(error, 'fieldErrors') ?? {}) as Record<string, string>;
  const fields: Errors = {};
  const other: string[] = [];
  for (const [key, message] of Object.entries(raw)) {
    const field = key.replace(/^input\./, '').split('.')[0] as Field;
    if (key.startsWith('input.')) fields[field] ??= message;
    else other.push(message);
  }
  return { fields, other: other[0] };
}

function Section({
  title,
  description,
  children,
}: Readonly<{ title: string; description?: string; children: ReactNode }>) {
  const id = `book-${title.toLowerCase().replace(/\W+/g, '-')}`;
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

interface BookFormProps {
  options: BookFormOptions;
  /** The saved book when editing; undefined when adding one. */
  book?: AdminBookDetail;
  initial: BookFormValues;
  backTo: string;
}

/**
 * Every field of a book (FR-ADM-07): text, writer and publisher, format and language,
 * categories with the primary one, price and stock, both covers through the image upload
 * (T-11.6, FR-ADM-08) and the catalogs that decide who sees it. Errors show inline, from
 * these checks first and then from the API.
 */
function BookForm({ options, book, initial, backTo }: Readonly<BookFormProps>) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  // "Check N fields" only while a field still shows an error; other messages stay.
  const [formErrorIsSummary, setFormErrorIsSummary] = useState(false);
  // On create the slug follows the title until the admin types one.
  const [slugEdited, setSlugEdited] = useState(Boolean(book));
  const [uploads, setUploads] = useState(0);
  const [createBook, created] = useMutation(ADMIN_CREATE_BOOK_MUTATION, { update: evictCatalogue });
  const [updateBook, updated] = useMutation(ADMIN_UPDATE_BOOK_MUTATION, { update: evictCatalogue });
  const saving = created.loading || updated.loading;

  const slug = slugEdited ? values.slug : slugify(values.title);
  const set = <K extends Field>(field: K, value: BookFormValues[K]) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const busy = (b: boolean) => setUploads((n) => n + (b ? 1 : -1));

  const setCategories = (ids: string[]) => {
    setValues((v) => ({
      ...v,
      categoryIds: ids,
      // The primary category must be one of the tags: keep it, or take the first.
      primaryCategoryId: ids.includes(v.primaryCategoryId) ? v.primaryCategoryId : (ids[0] ?? ''),
    }));
    setErrors((e) => ({ ...e, categoryIds: undefined, primaryCategoryId: undefined }));
  };

  const showErrors = (next: Errors, message: string, summary = true) => {
    setErrors(next);
    setFormError(message);
    setFormErrorIsSummary(summary);
    // Move to the first field with a problem (after React renders the errors).
    requestAnimationFrame(() => {
      const first = formRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"], [data-invalid="true"] button',
      );
      first?.focus();
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (uploads > 0 || saving) return;
    const current = { ...values, slug };
    const problems = validate(current);
    const count = Object.keys(problems).length;
    if (count > 0) {
      showErrors(problems, `Check ${pluralize(count, 'field')} marked below.`);
      return;
    }
    setFormError(undefined);
    const input = toBookInput(current, slugEdited);
    try {
      if (book) {
        const { data } = await updateBook({ variables: { id: book.id, input } });
        if (data) setValues(toAdminBookDetail(data.adminUpdateBook).values);
        showToast({ message: `Changes to “${input.title}” saved.` });
      } else {
        const { data } = await createBook({ variables: { input } });
        if (!data) return;
        showToast({ message: `“${input.title}” added. It is in the shop now.` });
        navigate(routes.adminBook(data.adminCreateBook.id), { replace: true });
      }
    } catch (error) {
      const code = apiErrorCode(error);
      if (code === 'BAD_USER_INPUT') {
        const { fields, other } = serverErrors(error);
        const count = Object.keys(fields).length;
        showErrors(fields, other ?? `Check ${pluralize(count, 'field')} marked below.`, !other);
      } else {
        setFormErrorIsSummary(false);
        setFormError(
          code === 'NOT_FOUND'
            ? 'This book no longer exists.'
            : apiErrorMessage(error, 'The book could not be saved. Please try again.'),
        );
      }
    }
  };

  const shownFormError =
    formErrorIsSummary && !Object.values(errors).some(Boolean) ? undefined : formError;
  const chosenCategories = options.categories.filter((c) => values.categoryIds.includes(c.id));
  const format = options.formats.find((f) => f.code === values.formatCode);
  const audience = bookAudience(options.catalogs.filter((c) => values.catalogIds.includes(c.id)));
  const audienceHint: Record<typeof audience, string> = {
    everyone: 'Shown to everyone, also guests.',
    members: 'Shown to logged-in members only.',
    nobody: 'Not shown in the shop: none of these catalogs is active for shoppers.',
  };

  return (
    <form ref={formRef} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-6">
      <Section title="Book">
        <TextInput
          label="Title"
          required
          maxLength={255}
          value={values.title}
          error={errors.title}
          onChange={(e) => set('title', e.target.value)}
        />
        <TextInput
          label="Slug"
          maxLength={255}
          value={slug}
          error={errors.slug}
          hint={
            book
              ? `The book's address: ${routes.book(book.slug)}. Changing it breaks old links.`
              : 'The book’s address, made from the title. If another book uses it, -2 is added.'
          }
          onChange={(e) => {
            setSlugEdited(true);
            set('slug', e.target.value.toLowerCase());
          }}
        />
        <TextArea
          label="Short description"
          required
          rows={2}
          maxLength={SHORT_MAX}
          hint="Shown on book cards in the catalogue."
          value={values.shortDescription}
          error={errors.shortDescription}
          onChange={(e) => set('shortDescription', e.target.value)}
        />
        <TextArea
          label="Description"
          rows={6}
          maxLength={DESCRIPTION_MAX}
          hint="Shown on the book's page."
          value={values.description}
          error={errors.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Section>

      <Section title="Details">
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Writer"
            required
            placeholder="Choose a writer"
            options={options.authors.map((a) => ({ value: a.id, label: a.name }))}
            value={values.authorId}
            error={errors.authorId}
            onChange={(e) => set('authorId', e.target.value)}
          />
          <Select
            label="Publisher"
            placeholder="No publisher"
            options={options.publishers.map((p) => ({ value: p.id, label: p.name }))}
            value={values.publisherId}
            error={errors.publisherId}
            onChange={(e) => set('publisherId', e.target.value)}
          />
          <Select
            label="Format"
            required
            placeholder="Choose a format"
            options={options.formats.map((f) => ({ value: f.code, label: f.name }))}
            value={values.formatCode}
            error={errors.formatCode}
            onChange={(e) => set('formatCode', e.target.value)}
          />
          <Select
            label="Language"
            required
            placeholder="Choose a language"
            options={options.languages.map((l) => ({ value: l.code, label: l.name }))}
            value={values.languageCode}
            error={errors.languageCode}
            onChange={(e) => set('languageCode', e.target.value)}
          />
          <TextInput
            label="ISBN"
            maxLength={17}
            inputMode="numeric"
            hint="ISBN-10 or ISBN-13, e.g. 978-93-5543-219-3. Optional."
            value={values.isbn}
            error={errors.isbn}
            onChange={(e) => set('isbn', e.target.value)}
          />
          <TextInput
            label="Published on"
            type="date"
            hint="New Launches lists books by this date."
            value={values.publishedAt}
            error={errors.publishedAt}
            onChange={(e) => set('publishedAt', e.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Categories"
        description="Tags for the catalogue filters; the primary one is the breadcrumb."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <MultiSelect
            label="Categories"
            required
            filterable
            placeholder="Choose categories"
            options={options.categories.map((c) => ({ value: c.id, label: c.label }))}
            value={values.categoryIds}
            error={errors.categoryIds}
            onChange={setCategories}
          />
          <Select
            label="Primary category"
            required
            placeholder={
              chosenCategories.length ? 'Choose one of the categories' : 'Choose categories first'
            }
            disabled={chosenCategories.length === 0}
            options={chosenCategories.map((c) => ({ value: c.id, label: c.label }))}
            value={values.primaryCategoryId}
            error={errors.primaryCategoryId}
            onChange={(e) => set('primaryCategoryId', e.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Price and stock"
        description="New prices apply to new carts and orders; past orders keep theirs."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label="Price (₹)"
            required
            inputMode="decimal"
            value={values.price}
            error={errors.price}
            onChange={(e) => set('price', e.target.value)}
          />
          <TextInput
            label="Stock"
            required
            inputMode="numeric"
            hint={
              format?.isDigital
                ? 'eBooks are always available; stock is not used.'
                : 'Copies on hand.'
            }
            value={values.stockQty}
            error={errors.stockQty}
            onChange={(e) => set('stockQty', e.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Covers"
        description={
          book
            ? 'A new image is uploaded at once, but the book shows it only after you save.'
            : undefined
        }
      >
        <div className="grid gap-6 md:grid-cols-2">
          <ImageUpload
            label="Front cover"
            kind="cover"
            required
            value={values.coverFront}
            saved={book?.values.coverFront ?? null}
            error={errors.coverFront}
            onChange={(v) => set('coverFront', v)}
            onBusyChange={busy}
          />
          <ImageUpload
            label="Back cover"
            kind="cover"
            removable
            value={values.coverBack}
            saved={book ? book.values.coverBack : null}
            error={errors.coverBack}
            hint="Optional. JPEG, PNG or WebP, at most 2 MB."
            onChange={(v) => set('coverBack', v)}
            onBusyChange={busy}
          />
        </div>
      </Section>

      <Section title="Shop" description="Catalogs decide who sees the book.">
        <MultiSelect
          label="Catalogs"
          required
          placeholder="Choose catalogs"
          options={options.catalogs.map((c) => ({
            value: c.id,
            label: `${c.name} (${c.isActive ? audienceLabel[bookAudience([c])].toLowerCase() : 'inactive'})`,
          }))}
          value={values.catalogIds}
          error={errors.catalogIds}
          hint={values.catalogIds.length ? audienceHint[audience] : undefined}
          onChange={(ids) => set('catalogIds', ids)}
        />
      </Section>

      <div className="flex flex-col gap-4 bg-layer p-4 md:p-6">
        {shownFormError && (
          <p
            role="alert"
            className="border-l-4 border-error bg-background px-4 py-3 text-body text-fg"
          >
            {shownFormError}
          </p>
        )}
        {uploads > 0 && (
          <p className="text-label text-fg-secondary">Wait for the image upload to finish.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={saving} disabled={uploads > 0}>
            {book ? 'Save changes' : 'Add book'}
          </Button>
          <Link
            to={backTo}
            className="inline-flex min-h-12 items-center px-4 text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}

/** Back to the list with the filters it had (passed in the link's state). */
function useBackToList() {
  const location = useLocation();
  const state = location.state as { listSearch?: string; listPath?: string } | null;
  // The list the admin came from: Books, or Inventory (T-11.8), with its filters.
  return `${state?.listPath ?? routes.adminSection('books')}${state?.listSearch ?? ''}`;
}

function BackLink({ to }: Readonly<{ to: string }>) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 self-start text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
    >
      <ChevronLeftIcon size={16} />
      {to.startsWith(routes.adminSection('inventory')) ? 'Inventory' : 'All books'}
    </Link>
  );
}

/** Writers, publishers, catalogs, categories, formats and languages for the form. */
function useFormOptions() {
  const { data, previousData, error, refetch } = useQuery(ADMIN_BOOK_OPTIONS_QUERY, {
    fetchPolicy: 'cache-and-network',
  });
  const raw = data ?? previousData;
  return { options: raw ? toBookFormOptions(raw) : undefined, error, refetch };
}

/** Add a book (T-11.7, FR-ADM-07). It is active at once, in the catalogs shown to guests. */
export function AdminNewBookPage() {
  const backTo = useBackToList();
  const { options, error, refetch } = useFormOptions();

  let body: ReactNode;
  if (options) {
    const initial: BookFormValues = {
      title: '',
      slug: '',
      shortDescription: '',
      description: '',
      isbn: '',
      authorId: '',
      publisherId: '',
      formatCode: options.formats.find((f) => f.code === 'paperback')?.code ?? '',
      languageCode: options.languages.find((l) => l.code === 'en')?.code ?? '',
      categoryIds: [],
      primaryCategoryId: '',
      price: '',
      stockQty: '0',
      publishedAt: '',
      coverFront: null,
      coverBack: null,
      // By default the book is for everyone: the active catalogs shown to guests.
      catalogIds: options.catalogs
        .filter((c) => c.isActive && c.visibleTo.includes('guest'))
        .map((c) => c.id),
    };
    body = <BookForm options={options} initial={initial} backTo={backTo} />;
  } else {
    body = <QueryFallback label="the book form" error={error} onRetry={() => void refetch()} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={backTo} />
      <AdminPageHeader
        title="Add book"
        description="One book per format: a paperback and its eBook are two books. Fields marked * are required."
      />
      {body}
    </div>
  );
}

/** Edit a book (T-11.7, FR-ADM-07), and hide or show it in the shop (BR-10). */
export function AdminEditBookPage() {
  const { bookId = '' } = useParams();
  const backTo = useBackToList();
  const { options, error: optionsError, refetch: refetchOptions } = useFormOptions();
  const { data, error, refetch } = useQuery(ADMIN_BOOK_QUERY, {
    variables: { id: bookId },
    fetchPolicy: 'cache-and-network',
  });

  // A malformed ID is answered with BAD_USER_INPUT: the same as "no such book" here.
  if (data?.adminBook === null || apiErrorCode(error) === 'BAD_USER_INPUT') {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={backTo} />
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that book.</h1>
        <p className="text-body text-fg-secondary">
          It may have been typed wrongly. Search for it in the book list.
        </p>
      </div>
    );
  }
  if (!data?.adminBook || !options) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={backTo} />
        <QueryFallback
          label="the book"
          error={error ?? optionsError}
          onRetry={() => {
            void refetch();
            void refetchOptions();
          }}
        />
      </div>
    );
  }

  const book = toAdminBookDetail(data.adminBook);
  const { audience } = book;
  const inShop = book.isActive && audience !== 'nobody';

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={backTo} />
      <AdminPageHeader
        title={book.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ActiveBadge active={book.isActive} />
            {audience !== 'everyone' && (
              <StatusBadge
                label={audienceLabel[audience]}
                tone={audience === 'members' ? 'info' : 'warning'}
              />
            )}
            <span>{pluralize(book.copiesSold, 'copy', 'copies')} sold</span>
          </span>
        }
        actions={
          <>
            {inShop && (
              <a
                href={routes.book(book.slug)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center justify-between gap-8 bg-secondary px-4 text-body text-fg-on-primary hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                View in shop
                <span className="sr-only"> (opens in a new tab)</span>
                <LaunchIcon size={16} />
              </a>
            )}
            <BookActiveButton book={book} look="button" />
          </>
        }
      />
      <BookForm key={book.id} options={options} book={book} initial={book.values} backTo={backTo} />
    </div>
  );
}
