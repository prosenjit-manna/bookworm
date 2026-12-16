import { CategoryList } from './CategoryList';

/** Left category sidebar on catalogue pages; sticky under the header on large screens. FR-CAT-02 */
export function CategorySidebar() {
  return (
    <aside
      aria-label="Categories"
      className="sticky top-header hidden h-[calc(100vh-var(--spacing-header))] w-sidebar shrink-0 overflow-y-auto py-4 lg:block"
    >
      <CategoryList />
    </aside>
  );
}
