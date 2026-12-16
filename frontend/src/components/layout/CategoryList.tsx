import { useQuery } from '@apollo/client/react';
import { NavLink } from 'react-router';
import { CATEGORIES_QUERY } from '../../graphql/operations/catalog';
import { routes } from '../../utils/routes';

interface CategoryListProps {
  /** Called after a category is picked (closes the mobile menu). */
  onNavigate?: () => void;
}

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `block border-l-4 px-4 py-2 text-body transition-colors ${
    isActive
      ? 'border-interactive bg-layer-hover font-semibold text-fg'
      : 'border-transparent text-fg hover:bg-layer-hover'
  }`;

/** Category list from the left sidebar: All, Romance, Mystery, ... FR-CAT-02 */
export function CategoryList({ onNavigate }: Readonly<CategoryListProps>) {
  // While loading (or if it fails) only "All" is shown; the catalogue still works.
  const categories = useQuery(CATEGORIES_QUERY).data?.categories ?? [];
  return (
    <ul className="flex flex-col">
      <li>
        <NavLink to={routes.home} end className={itemClass} onClick={onNavigate}>
          All
        </NavLink>
      </li>
      {categories.map((c) => (
        <li key={c.slug}>
          <NavLink to={routes.category(c.slug)} className={itemClass} onClick={onNavigate}>
            {c.name}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
