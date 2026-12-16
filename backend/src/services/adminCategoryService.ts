// Admin Console: categories (T-11.10, FR-ADM-11, BR-10).
//
// - The admin list is every category (also those not in the sidebar); the frontend draws
//   the tree from parentId. Each has the number of books that use it directly (tagged or
//   primary, any status).
// - Create and update check every field at once: name unique among its siblings (case
//   ignored), slug unique (made from the name when empty on create), parent exists, is not
//   the category itself or one of its sub-categories (no loops), and the tree stays at most
//   MAX_CATEGORY_DEPTH levels deep. Category writes take one advisory lock, so two moves at
//   the same moment cannot build a loop between them.
// - Delete only works for a category with no sub-categories and no books (hidden books
//   count too: books are never deleted, BR-10). Otherwise IN_USE with both counts.
// - The shop reads categories live, so the sidebar and breadcrumbs follow at once.

import { QueryTypes, UniqueConstraintError, type Transaction } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import { MAX_CATEGORY_DEPTH, type AdminCategoryInput } from '../graphql/validation.js';
import type { Category } from '../models/Category.js';
import { models } from '../models/index.js';
import { slugify, uniqueSlug } from './adminBookService.js';
import { listCategories } from './catalogService.js';

export const listAdminCategories = listCategories;

/** Books per category (tagged or primary, any status), not counting sub-categories. */
export async function ownBookCounts(transaction?: Transaction): Promise<Map<string, number>> {
  const rows = await sequelize.query<{ category_id: string; count: number }>(
    `SELECT category_id, COUNT(DISTINCT book_id)::int AS count FROM (
        SELECT category_id, book_id FROM book_categories
        UNION
        SELECT primary_category_id, id FROM books WHERE primary_category_id IS NOT NULL
      ) used GROUP BY category_id`,
    { type: QueryTypes.SELECT, transaction },
  );
  return new Map(rows.map((r) => [r.category_id, r.count]));
}

type FieldErrors = Record<string, string>;
const invalid = (fieldErrors: FieldErrors) =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });

/** One category write at a time (loops need the whole tree to stay as read). */
const lockTree = (transaction: Transaction) =>
  sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('bookworm:categories'))`, {
    transaction,
  });

/** Level of a category: 1 for top level. */
function levelOf(all: readonly Category[], id: string): number {
  let level = 0;
  let current = all.find((c) => c.id === id);
  while (current && level <= all.length) {
    level++;
    const parentId = current.parentId;
    current = parentId ? all.find((c) => c.id === parentId) : undefined;
  }
  return level;
}

/** Levels below a category in its own subtree: 0 for a leaf. */
function heightOf(all: readonly Category[], id: string): number {
  const children = all.filter((c) => c.parentId === id);
  return children.length ? 1 + Math.max(...children.map((c) => heightOf(all, c.id))) : 0;
}

/** True when `candidate` is `id` or one of its sub-categories (would make a loop). */
function isSelfOrBelow(all: readonly Category[], id: string, candidate: string): boolean {
  let current: string | null | undefined = candidate;
  for (let steps = 0; current && steps <= all.length; steps++) {
    if (current === id) return true;
    current = all.find((c) => c.id === current)?.parentId;
  }
  return false;
}

/** Every check on the form against the current tree; all problems at once. */
async function checkCategory(
  input: AdminCategoryInput,
  id: string | null,
  all: readonly Category[],
) {
  const errors: FieldErrors = {};
  if (input.parentId) {
    const parent = all.find((c) => c.id === input.parentId);
    if (!parent)
      errors['input.parentId'] = 'This parent category no longer exists. Choose another.';
    else if (id && isSelfOrBelow(all, id, input.parentId))
      errors['input.parentId'] =
        'A category cannot go inside itself or one of its own sub-categories. Choose another parent.';
    else if (levelOf(all, parent.id) + 1 + (id ? heightOf(all, id) : 0) > MAX_CATEGORY_DEPTH)
      errors['input.parentId'] =
        `Categories can be at most ${MAX_CATEGORY_DEPTH} levels deep. Choose a parent higher up.`;
  }
  const name = input.name.toLocaleLowerCase('en');
  const twin = all.find(
    (c) => c.id !== id && c.parentId === input.parentId && c.name.toLocaleLowerCase('en') === name,
  );
  if (twin)
    errors['input.name'] = input.parentId
      ? 'Another category under this parent already has this name'
      : 'Another top-level category already has this name';
  if (input.slug && all.some((c) => c.id !== id && c.slug === input.slug))
    errors['input.slug'] = 'Another category already uses this slug';
  if (Object.keys(errors).length) throw invalid(errors);
}

/** A slug race between two saves: the unique index decides. */
async function withUniqueSlug<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof UniqueConstraintError)
      throw invalid({ 'input.slug': 'Another category already uses this slug' });
    throw error;
  }
}

export function createCategory(input: AdminCategoryInput): Promise<Category> {
  return withUniqueSlug(() =>
    sequelize.transaction(async (transaction) => {
      await lockTree(transaction);
      const all = await models.Category.findAll({ transaction });
      await checkCategory(input, null, all);
      const slug =
        input.slug ??
        (await uniqueSlug(
          slugify(input.name, { fallback: 'category', max: 90 }),
          models.Category,
          transaction,
        ));
      // No sort order: after every other category, so it shows last in the sidebar.
      const sortOrder =
        input.sortOrder ?? Math.min(9999, Math.max(-1, ...all.map((c) => c.sortOrder)) + 1);
      return models.Category.create(
        {
          name: input.name,
          slug,
          parentId: input.parentId,
          sortOrder,
          showInSidebar: input.showInSidebar,
        },
        { transaction },
      );
    }),
  );
}

export function updateCategory(id: string, input: AdminCategoryInput): Promise<Category> {
  return withUniqueSlug(() =>
    sequelize.transaction(async (transaction) => {
      await lockTree(transaction);
      const all = await models.Category.findAll({ transaction });
      const category = all.find((c) => c.id === id);
      if (!category) throw appError('NOT_FOUND', 'Category not found.');
      await checkCategory(input, id, all);
      // An empty slug or sort order keeps the current one (shared links keep working).
      return category.update(
        {
          name: input.name,
          slug: input.slug ?? category.slug,
          parentId: input.parentId,
          sortOrder: input.sortOrder ?? category.sortOrder,
          showInSidebar: input.showInSidebar,
        },
        { transaction },
      );
    }),
  );
}

/** "2 sub-categories and 5 books", for the IN_USE message. */
const inUseMessage = (children: number, books: number) => {
  const parts = [
    children ? `${children} ${children === 1 ? 'sub-category' : 'sub-categories'}` : '',
    books ? `${books} ${books === 1 ? 'book' : 'books'} (hidden books count too)` : '',
  ].filter(Boolean);
  const what = [
    children ? (children === 1 ? 'sub-category' : 'sub-categories') : '',
    books ? (books === 1 ? 'book' : 'books') : '',
  ].filter(Boolean);
  return (
    `This category has ${parts.join(' and ')}. Move the ${what.join(' and ')} to another ` +
    'category first; then you can delete it.'
  );
};

/** Deletes a category that has no sub-categories and no books (BR-10). Returns the id. */
export async function deleteCategory(id: string): Promise<string> {
  await sequelize.transaction(async (transaction) => {
    await lockTree(transaction);
    const category = await models.Category.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!category) throw appError('NOT_FOUND', 'Category not found.');
    const childCount = await models.Category.count({ where: { parentId: id }, transaction });
    // The row lock above makes a book saved at this moment wait (its reference check
    // needs the row), so it is either counted here or fails its own save.
    const [{ count: bookCount }] = await sequelize.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM (
          SELECT b.id FROM books b WHERE b.primary_category_id = :id
          UNION
          SELECT bc.book_id FROM book_categories bc WHERE bc.category_id = :id
        ) used`,
      { replacements: { id }, type: QueryTypes.SELECT, transaction },
    );
    if (childCount || bookCount)
      throw appError('IN_USE', inUseMessage(childCount, bookCount), { bookCount, childCount });
    await category.destroy({ transaction });
  });
  return id;
}
