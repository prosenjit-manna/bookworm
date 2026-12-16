// Catalogue reads shared by the resolvers. Book visibility (FR-CAT-05) comes from
// entitlementService.

import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import type { Category } from '../models/Category.js';
import { models } from '../models/index.js';
import { VISIBLE_BOOK_SQL } from './entitlementService.js';

export function listCategories() {
  return models.Category.findAll({
    order: [
      ['sortOrder', 'ASC'],
      ['name', 'ASC'],
    ],
  });
}

/** The category with this slug plus all its sub-categories; [] when the slug is unknown. */
export function categoryIdsWithDescendants(
  categories: readonly Category[],
  slug: string,
): string[] {
  const root = categories.find((c) => c.slug === slug);
  if (!root) return [];
  const ids = [root.id];
  for (let i = 0; i < ids.length; i++) {
    for (const c of categories) if (c.parentId === ids[i]) ids.push(c.id);
  }
  return ids;
}

/**
 * Visible books per category id, in one query. A category counts its own books and its
 * sub-categories' books once each, matching what `books(filter: { categorySlug })` lists.
 */
export async function bookCountsByCategory(
  roleCode: RoleCode,
  categories: readonly Category[],
): Promise<Map<string, number>> {
  const rows = await sequelize.query<{ category_id: string; book_id: string }>(
    `SELECT DISTINCT bc.category_id, bc.book_id
       FROM book_categories bc
       JOIN books b ON b.id = bc.book_id
      WHERE ${VISIBLE_BOOK_SQL}`,
    { replacements: { roleCode }, type: QueryTypes.SELECT },
  );
  const booksByCategory = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = booksByCategory.get(r.category_id) ?? new Set<string>();
    set.add(r.book_id);
    booksByCategory.set(r.category_id, set);
  }
  const counts = new Map<string, number>();
  for (const c of categories) {
    const books = new Set<string>();
    for (const id of categoryIdsWithDescendants(categories, c.slug)) {
      for (const book of booksByCategory.get(id) ?? []) books.add(book);
    }
    counts.set(c.id, books.size);
  }
  return counts;
}

export function listLanguages() {
  return models.Language.findAll({ order: [['name', 'ASC']] });
}

export function listBookFormats() {
  return models.BookFormat.findAll({ order: [['id', 'ASC']] });
}

/** Active policies of the active store, for the footer. */
export function listStorePolicies() {
  return models.StorePolicy.findAll({
    where: { isActive: true },
    include: [{ association: 'store', where: { isActive: true }, attributes: [] }],
    order: [['type', 'ASC']],
  });
}
