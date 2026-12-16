import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useId, useRef, useState } from 'react';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DeleteDialog } from '../../components/admin/DeleteDialog';
import {
  FormDialog,
  serverFieldErrors,
  useFocusFirstError,
  type Errors,
} from '../../components/admin/FormDialog';
import { Select, TextInput } from '../../components/admin/FormFields';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { Button } from '../../components/ui/Button';
import { AddIcon, ChevronDownIcon, ChevronRightIcon, LaunchIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_CATEGORIES_QUERY,
  ADMIN_CREATE_CATEGORY_MUTATION,
  ADMIN_DELETE_CATEGORY_MUTATION,
  ADMIN_UPDATE_CATEGORY_MUTATION,
  buildCategoryTree,
  evictCategories,
  flattenTree,
  subtreeHeight,
  type CategoryNode,
} from '../../graphql/operations/adminCategories';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';
import { SLUG_PATTERN, slugify } from '../../utils/slug';

/** Same limits as the API (AdminCategoryInput). */
const MAX_DEPTH = 5;
const NAME_MAX = 100;
const SORT_MAX = 9999;

const linkClass =
  'text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50';

/** Which form is open; a new `key` per opening gives fresh values (see AdminWritersPage). */
interface FormState {
  key: number;
  open: boolean;
  category: CategoryNode | null;
  /** "Add sub-category": the parent to start with. */
  parentId: string | null;
}

/**
 * Categories (T-11.10, FR-ADM-11): the category tree with each category's sidebar status,
 * sort order and number of books; sub-categories can be folded away. Add, edit (also move
 * to another parent) and delete in dialogs. The API refuses loops and more than five
 * levels, and a delete while sub-categories or books (also hidden ones, BR-10) use it.
 * The shop's sidebar and breadcrumbs read the same data, so they follow at once.
 */
export function AdminCategoriesPage() {
  const { data, previousData, error, refetch } = useQuery(ADMIN_CATEGORIES_QUERY, {
    fetchPolicy: 'cache-and-network',
  });
  const list = (data ?? previousData)?.adminCategories;
  const tree = list ? buildCategoryTree(list) : [];
  const all = flattenTree(tree);
  const addRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [form, setForm] = useState<FormState>({
    key: 0,
    open: false,
    category: null,
    parentId: null,
  });
  const [deleting, setDeleting] = useState<CategoryNode | null>(null);
  const [deleteCategory] = useMutation(ADMIN_DELETE_CATEGORY_MUTATION, {
    update: evictCategories,
  });

  const openForm = (category: CategoryNode | null, parentId: string | null = null) =>
    setForm((f) => ({ key: f.key + 1, open: true, category, parentId }));
  const toggle = (id: string) =>
    setCollapsed((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const parents = all.filter((c) => c.children.length > 0);
  const inSidebar = all.filter((c) => c.showInSidebar).length;

  let body;
  if (!list)
    body = <QueryFallback label="the categories" error={error} onRetry={() => void refetch()} />;
  else if (tree.length === 0)
    body = <p className="bg-layer p-6 text-body text-fg-secondary">There are no categories yet.</p>;
  else
    body = (
      <section aria-labelledby="category-tree-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-layer p-4">
          <h2 id="category-tree-title" className="text-body text-fg">
            {pluralize(all.length, 'category', 'categories')}, {inSidebar} in the shop’s sidebar
          </h2>
          <div className="flex gap-4">
            <button
              type="button"
              className={linkClass}
              disabled={collapsed.size === 0}
              onClick={() => setCollapsed(new Set())}
            >
              Expand all
            </button>
            <button
              type="button"
              className={linkClass}
              disabled={collapsed.size === parents.length}
              onClick={() => setCollapsed(new Set(parents.map((c) => c.id)))}
            >
              Collapse all
            </button>
          </div>
        </div>
        <CategoryList
          nodes={tree}
          label="Category tree"
          collapsed={collapsed}
          onToggle={toggle}
          onEdit={(c) => openForm(c)}
          onAddChild={(c) => openForm(null, c.id)}
          onDelete={setDeleting}
        />
      </section>
    );

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Categories"
        description="Top-level categories with their sub-categories, in sidebar order. The shop’s sidebar lists the ones marked “In sidebar”; breadcrumbs follow the tree."
        actions={
          <Button ref={addRef} icon={<AddIcon size={16} />} onClick={() => openForm(null)}>
            Add category
          </Button>
        }
      />
      {body}
      <CategoryDialog
        key={form.key}
        open={form.open}
        category={form.category}
        initialParentId={form.parentId}
        all={all}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
      />
      <DeleteDialog
        noun="category"
        item={deleting}
        blockedReason={(c) => inUseReason(c)}
        confirmMessage="No book and no sub-category uses it. Deleting removes it for good; this cannot be undone."
        onDelete={(c) => deleteCategory({ variables: { id: c.id } })}
        onClose={() => setDeleting(null)}
        afterDelete={() => addRef.current?.focus()}
      />
    </div>
  );
}

/** Why a category cannot be deleted (same wording as the API's IN_USE), or undefined. */
function inUseReason(c: CategoryNode): string | undefined {
  const children = c.children.length;
  const books = c.ownBookCount;
  if (!children && !books) return undefined;
  const has = [
    children ? pluralize(children, 'sub-category', 'sub-categories') : '',
    books ? `${pluralize(books, 'book')} (hidden books count too)` : '',
  ].filter(Boolean);
  const move = [
    children ? (children === 1 ? 'sub-category' : 'sub-categories') : '',
    books ? (books === 1 ? 'book' : 'books') : '',
  ].filter(Boolean);
  const where = books ? ' (books: in each book’s form)' : '';
  return `This category has ${has.join(' and ')}. Move the ${move.join(' and ')} to another category${where} first; then you can delete it.`;
}

interface CategoryListProps {
  nodes: readonly CategoryNode[];
  label?: string;
  id?: string;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onEdit: (c: CategoryNode) => void;
  onAddChild: (c: CategoryNode) => void;
  onDelete: (c: CategoryNode) => void;
}

/** One level of the tree: nested lists, so screen readers announce the levels. */
function CategoryList({ nodes, label, id, ...props }: Readonly<CategoryListProps>) {
  return (
    <ul
      id={id}
      aria-label={label}
      className={
        label
          ? 'flex flex-col gap-px'
          : 'ml-6 flex flex-col gap-px border-l border-line-strong pl-4'
      }
    >
      {nodes.map((c) => (
        <CategoryItem key={c.id} node={c} {...props} />
      ))}
    </ul>
  );
}

function CategoryItem({
  node: c,
  ...props
}: Readonly<Omit<CategoryListProps, 'nodes' | 'label' | 'id'> & { node: CategoryNode }>) {
  const childrenId = useId();
  const open = !props.collapsed.has(c.id);
  const hasChildren = c.children.length > 0;
  return (
    <li className="flex flex-col gap-px">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-layer px-2 py-3 hover:bg-layer-hover">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {hasChildren ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={childrenId}
              onClick={() => props.onToggle(c.id)}
              className="flex h-8 w-8 shrink-0 items-center justify-center text-fg hover:bg-layer-selected focus-visible:outline-2 focus-visible:outline-focus"
            >
              {open ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
              <span className="sr-only">Sub-categories of “{c.name}”</span>
            </button>
          ) : (
            <span aria-hidden="true" className="w-8 shrink-0" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold text-fg">{c.name}</span>
            <span className="text-label text-fg-secondary">
              {c.slug}
              {hasChildren &&
                ` · ${pluralize(c.children.length, 'sub-category', 'sub-categories')}`}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-10 sm:pl-0">
          {c.showInSidebar ? (
            <StatusBadge label="In sidebar" tone="success" />
          ) : (
            <StatusBadge label="Not in sidebar" tone="neutral" />
          )}
          <span className="w-20 text-label text-fg-secondary">Order {c.sortOrder}</span>
          <span className="w-20 text-label text-fg-secondary">
            {pluralize(c.ownBookCount, 'book')}
          </span>
          <span className="flex gap-4">
            <button type="button" onClick={() => props.onEdit(c)} className={linkClass}>
              Edit<span className="sr-only"> “{c.name}”</span>
            </button>
            {c.level < MAX_DEPTH && (
              <button type="button" onClick={() => props.onAddChild(c)} className={linkClass}>
                Add sub-category<span className="sr-only"> to “{c.name}”</span>
              </button>
            )}
            <button type="button" onClick={() => props.onDelete(c)} className={linkClass}>
              Delete<span className="sr-only"> “{c.name}”</span>
            </button>
          </span>
        </div>
      </div>
      {hasChildren && open && <CategoryList nodes={c.children} id={childrenId} {...props} />}
    </li>
  );
}

// ---- Form ---------------------------------------------------------------------------

interface CategoryDialogProps {
  open: boolean;
  /** Null: add a new category. */
  category: CategoryNode | null;
  initialParentId: string | null;
  all: readonly CategoryNode[];
  onClose: () => void;
}

/** Add or edit a category: name, slug, parent, sort order, show in sidebar (FR-ADM-11). */
function CategoryDialog({
  open,
  category,
  initialParentId,
  all,
  onClose,
}: Readonly<CategoryDialogProps>) {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const focusErrors = useFocusFirstError(formRef);
  const [name, setName] = useState(category?.name ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(category));
  const [parentId, setParentId] = useState(category?.parent?.id ?? initialParentId ?? '');
  const [sortOrder, setSortOrder] = useState(category ? String(category.sortOrder) : '');
  const [showInSidebar, setShowInSidebar] = useState(category?.showInSidebar ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [create, created] = useMutation(ADMIN_CREATE_CATEGORY_MUTATION, {
    update: evictCategories,
  });
  const [edit, edited] = useMutation(ADMIN_UPDATE_CATEGORY_MUTATION, { update: evictCategories });
  const saving = created.loading || edited.loading;
  const shownSlug = slugEdited ? slug : slugify(name, { fallback: 'category', max: 90 });
  const checkboxId = useId();

  // Parents it can go under: not itself or its own sub-categories (no loops), and not so
  // deep that it (with its sub-categories) would pass five levels.
  const own = category ? new Set(flattenTree([category]).map((c) => c.id)) : new Set<string>();
  const height = category ? subtreeHeight(category) : 0;
  const parentOptions = all
    .filter((c) => !own.has(c.id) && c.level + 1 + height <= MAX_DEPTH)
    .map((c) => ({ value: c.id, label: c.path }));

  // The list may change while the form is open (another admin): keep the choice valid.
  useEffect(() => {
    if (parentId && !all.some((c) => c.id === parentId)) setParentId('');
  }, [all, parentId]);

  const clear = (field: string) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    const trimmedSort = sortOrder.trim();
    const next: Errors = {
      name: name.trim() ? undefined : 'Enter the name',
      slug:
        shownSlug.trim() && !SLUG_PATTERN.test(shownSlug.trim())
          ? 'Use lower-case letters, numbers and dashes'
          : undefined,
      sortOrder:
        trimmedSort && !(/^\d+$/.test(trimmedSort) && Number(trimmedSort) <= SORT_MAX)
          ? `Use a whole number from 0 to ${SORT_MAX.toLocaleString('en-IN')}`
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
      slug: slugEdited ? shownSlug.trim() || null : null,
      parentId: parentId || null,
      sortOrder: trimmedSort ? Number(trimmedSort) : null,
      showInSidebar,
    };
    try {
      if (category) {
        await edit({ variables: { id: category.id, input } });
        showToast({ message: `Changes to “${input.name}” saved.` });
      } else {
        await create({ variables: { input } });
        showToast({ message: `Category “${input.name}” added.` });
      }
      onClose();
    } catch (e) {
      const fieldErrors = serverFieldErrors(e);
      if (fieldErrors) {
        setErrors(fieldErrors);
        setFormError(undefined);
        focusErrors();
      } else setFormError(apiErrorMessage(e, 'The category could not be saved. Please try again.'));
    }
  };

  return (
    <FormDialog
      open={open}
      title={category ? 'Edit category' : 'Add category'}
      saveLabel={category ? 'Save changes' : 'Add category'}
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
        hint="Shown in the sidebar and breadcrumbs."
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
          category
            ? `The category’s address: ${routes.category(category.slug)}. Changing it breaks old links.`
            : 'The category’s address, made from the name. If another category uses it, -2 is added.'
        }
        onChange={(e) => {
          setSlug(e.target.value.toLowerCase());
          setSlugEdited(true);
          clear('slug');
        }}
      />
      <Select
        label="Parent"
        placeholder="None (top level)"
        options={parentOptions}
        value={parentId}
        error={errors.parentId}
        hint={
          category && height > 0
            ? `Its sub-categories move with it. Categories can be at most ${MAX_DEPTH} levels deep, so deeper parents are not offered.`
            : `Categories can be at most ${MAX_DEPTH} levels deep.`
        }
        onChange={(e) => {
          setParentId(e.target.value);
          clear('parentId');
        }}
      />
      <TextInput
        label="Sort order"
        type="number"
        inputMode="numeric"
        min={0}
        max={SORT_MAX}
        step={1}
        value={sortOrder}
        error={errors.sortOrder}
        hint={
          category
            ? 'Smaller numbers come first in the sidebar and in this tree.'
            : 'Smaller numbers come first. Leave empty to put it after every other category.'
        }
        onChange={(e) => {
          setSortOrder(e.target.value);
          clear('sortOrder');
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={checkboxId} className="flex min-h-10 items-center gap-3 text-body text-fg">
          <input
            id={checkboxId}
            type="checkbox"
            checked={showInSidebar}
            onChange={(e) => setShowInSidebar(e.target.checked)}
            aria-describedby={`${checkboxId}-hint`}
            className="h-5 w-5 accent-interactive"
          />
          Show in the shop’s sidebar
        </label>
        <p id={`${checkboxId}-hint`} className="text-label text-fg-placeholder">
          Hidden categories still work as book tags, in breadcrumbs and at their own address.
        </p>
      </div>
      {category && (
        <a
          href={routes.category(category.slug)}
          target="_blank"
          rel="noreferrer"
          className={`inline-flex items-center gap-2 self-start ${linkClass}`}
        >
          View in shop
          <LaunchIcon size={16} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
    </FormDialog>
  );
}
