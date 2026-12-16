import { NavLink } from 'react-router';
import { adminSections, adminSectionUrl } from './adminSections';

interface AdminSideMenuProps {
  /** Called after a link is picked (closes the menu on tablet and phone). */
  onNavigate?: () => void;
}

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `block border-l-4 px-4 py-2 text-body transition-colors ${
    isActive
      ? 'border-interactive bg-layer-hover font-semibold text-fg'
      : 'border-transparent text-fg hover:bg-layer-hover'
  }`;

/** Admin Console sections, in BRD §7.13 order. FR-ADM-02 */
export function AdminSideMenu({ onNavigate }: Readonly<AdminSideMenuProps>) {
  return (
    <nav aria-label="Admin">
      <ul className="flex flex-col">
        {adminSections.map((s) => (
          <li key={s.path}>
            <NavLink
              to={adminSectionUrl(s)}
              end={s.path === ''}
              className={itemClass}
              onClick={onNavigate}
            >
              {s.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
