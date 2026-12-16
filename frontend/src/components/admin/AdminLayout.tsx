import { useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  Outlet,
  ScrollRestoration,
  useLocation,
  useMatches,
  useNavigate,
} from 'react-router';
import { ADMIN_CONSOLE_QUERY } from '../../graphql/operations/admin';
import { useAuth } from '../../hooks/useAuth';
import { apiErrorCode } from '../../utils/apiError';
import { routes } from '../../utils/routes';
import { ThemeToggle } from '../layout/ThemeToggle';
import { Breadcrumb } from '../ui/Breadcrumb';
import { CloseIcon, LogoutIcon, MenuIcon, UserIcon } from '../ui/icons';
import { QueryFallback } from '../ui/QueryFallback';
import type { AdminRouteHandle } from './adminSections';
import { AdminNotAllowed } from './AdminNotAllowed';
import { AdminSideMenu } from './AdminSideMenu';
import { ToastProvider } from './ToastProvider';

const isCrumb = (handle: unknown): handle is AdminRouteHandle =>
  typeof (handle as AdminRouteHandle | undefined)?.crumb === 'string';

/**
 * Admin Console shell (FR-ADM-02): top bar (store name, admin name, Back to shop, theme,
 * Logout), side menu (a slide-in menu below the `lg` breakpoint, i.e. tablet and phone),
 * breadcrumb and the page, with toasts for every screen (T-11.2). Opens only after the
 * server confirms the Admin role.
 */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const matches = useMatches();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data, error, refetch } = useQuery(ADMIN_CONSOLE_QUERY, {
    fetchPolicy: 'network-only',
  });

  // Close the menu on navigation and with Escape.
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const crumbs = matches
    .filter((m) => isCrumb(m.handle))
    .map((m, i, all) => ({
      label: (m.handle as AdminRouteHandle).crumb,
      // A pathless parent reports '/admin/'; links use the canonical '/admin'.
      to: i < all.length - 1 ? m.pathname.replace(/(.)\/+$/, '$1') : undefined,
    }));
  const pageTitle = crumbs.at(-1)?.label;
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} · Admin · Book Worm` : 'Admin · Book Worm';
  }, [pageTitle]);

  // The server is the authority: a token whose user is no longer an admin is refused.
  const code = apiErrorCode(error);
  if (code === 'FORBIDDEN') return <AdminNotAllowed />;
  if (code === 'UNAUTHENTICATED') {
    return <Navigate to={routes.login} replace state={{ from: location.pathname }} />;
  }

  // Leave the console first: logging out on an /admin page would make RequireAdmin
  // send the now-guest user to Login instead of the shop.
  const signOut = async () => {
    await navigate(routes.home, { replace: true });
    await logout();
  };
  const name = data?.adminConsole.admin.firstName ?? user?.firstName ?? '';

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col bg-background text-fg">
        <a
          href="#admin-main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-primary focus:px-4 focus:py-2 focus:text-fg-on-primary"
        >
          Skip to content
        </a>

        <header className="sticky top-0 z-30 flex h-header items-center border-b border-line bg-background">
          <button
            type="button"
            className="flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover lg:hidden"
            aria-label={menuOpen ? 'Close admin menu' : 'Open admin menu'}
            aria-expanded={menuOpen}
            aria-controls="admin-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          <Link
            to={routes.admin}
            className="flex h-header items-center gap-2 px-4 text-body font-semibold whitespace-nowrap text-fg"
          >
            {data?.adminConsole.storeName ?? 'Book Worm'}
            <span className="font-normal text-fg-secondary">Admin</span>
          </Link>

          <div className="ml-auto flex items-center">
            <Link
              to={routes.home}
              className="flex h-header items-center px-4 text-body whitespace-nowrap text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg"
            >
              <span className="hidden sm:inline">Back to shop</span>
              <span className="sm:hidden">Shop</span>
            </Link>
            <ThemeToggle />
            <span className="hidden items-center gap-2 px-2 text-body text-fg-secondary md:flex">
              <UserIcon size={16} />
              {name}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover"
              aria-label={`Log out ${name}`}
              title="Log out"
            >
              <LogoutIcon />
            </button>
          </div>
        </header>

        <div className="flex flex-1">
          <aside
            aria-label="Admin sections"
            className="sticky top-header hidden h-[calc(100vh-var(--spacing-header))] w-sidebar shrink-0 overflow-y-auto border-r border-line py-4 lg:block"
          >
            <AdminSideMenu />
          </aside>

          {menuOpen && (
            <div className="fixed inset-x-0 top-header bottom-0 z-40 flex lg:hidden">
              <aside
                id="admin-menu"
                aria-label="Admin sections"
                className="h-full w-sidebar shrink-0 overflow-y-auto border-r border-line bg-background py-4"
              >
                <AdminSideMenu onNavigate={() => setMenuOpen(false)} />
              </aside>
              <button
                type="button"
                aria-label="Close admin menu"
                className="flex-1 bg-background/70"
                onClick={() => setMenuOpen(false)}
              />
            </div>
          )}

          <main id="admin-main" className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-6 lg:px-8">
            <Breadcrumb items={crumbs} />
            {data ? (
              <Outlet />
            ) : (
              <QueryFallback
                label="the Admin Console"
                error={error}
                onRetry={() => void refetch()}
              />
            )}
          </main>
        </div>
        <ScrollRestoration />
      </div>
    </ToastProvider>
  );
}
