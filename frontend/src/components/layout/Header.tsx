import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';
import { CartIcon, CatalogIcon, CloseIcon, LogoutIcon, MenuIcon, UserIcon } from '../ui/icons';
import { CategoryList } from './CategoryList';
import { navLinks } from './navLinks';
import { ThemeToggle } from './ThemeToggle';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `px-4 text-body transition-colors hover:text-fg ${isActive ? 'text-fg font-semibold' : 'text-fg-secondary'}`;

/**
 * Top bar: Book Worm logo, My Orders / My Wishlist / My Writers (+ Admin for admins),
 * cart badge, profile.
 * On small screens the links and categories move into a slide-in menu.
 * FR-GLB-01, FR-CRT-02, FR-MEM-06
 */
export function Header() {
  const { itemCount } = useCart();
  const { user, logout } = useAuth();
  // Admin Console link for admins only (FR-ADM-01); the server checks the role as well.
  const isAdmin = user?.role.code === 'ADMIN';
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close the mobile menu when the route changes.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background">
      <div className="flex h-header items-center">
        <button
          type="button"
          className="flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover lg:hidden"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <CloseIcon /> : <MenuIcon />}
        </button>

        <Link
          to={routes.home}
          className="flex h-header items-center gap-3 px-4 text-body font-semibold text-fg"
        >
          <CatalogIcon className="hidden lg:block" />
          Book Worm
        </Link>
        <span className="hidden h-6 w-px bg-line-strong lg:block" aria-hidden="true" />

        <nav aria-label="Main" className="hidden lg:flex">
          {navLinks.map((l) => (
            <NavLink key={l.to} to={l.to} className={navClass}>
              {l.label}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink to={routes.admin} className={navClass}>
              Admin
            </NavLink>
          )}
        </nav>

        <div className="ml-auto flex">
          <Link
            to={routes.checkout}
            className="relative flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover"
            aria-label={`Shopping cart, ${pluralize(itemCount, 'item')}`}
          >
            <CartIcon />
            {itemCount > 0 && (
              <span className="absolute top-2 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] leading-none font-semibold text-fg-on-color">
                {itemCount}
              </span>
            )}
          </Link>
          <ThemeToggle />
          {user ? (
            <>
              <span className="hidden items-center gap-2 px-2 text-body text-fg-secondary md:flex">
                <UserIcon size={16} />
                {user.firstName}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover"
                aria-label={`Log out ${user.firstName}`}
                title="Log out"
              >
                <LogoutIcon />
              </button>
            </>
          ) : (
            <Link
              to={routes.login}
              className="flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover"
              aria-label="Log in"
              title="Log in"
            >
              <UserIcon />
            </Link>
          )}
        </div>
      </div>

      {menuOpen && (
        <div
          id="mobile-menu"
          className="fixed inset-x-0 top-header bottom-0 z-40 overflow-y-auto bg-background lg:hidden"
        >
          <nav aria-label="Main mobile" className="flex flex-col border-b border-line py-2">
            {navLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className="px-4 py-3 text-body text-fg hover:bg-layer-hover"
              >
                {l.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink
                to={routes.admin}
                className="px-4 py-3 text-body text-fg hover:bg-layer-hover"
              >
                Admin
              </NavLink>
            )}
          </nav>
          <p className="px-4 pt-4 pb-2 text-label text-fg-secondary">Categories</p>
          <CategoryList onNavigate={() => setMenuOpen(false)} />
        </div>
      )}
    </header>
  );
}
