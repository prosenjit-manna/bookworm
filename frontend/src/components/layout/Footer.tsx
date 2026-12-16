import { Link } from 'react-router';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';
import { navLinks } from './navLinks';

/** Site footer shown on every page. FR-GLB-02 */
export function Footer() {
  const { delivery } = useStoreConfig();
  return (
    <footer className="border-t border-line bg-background">
      <div className="mx-auto flex max-w-content flex-col gap-6 px-4 py-8 lg:px-6 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col gap-2">
          <Link to={routes.home} className="text-body font-semibold text-fg">
            Book Worm
          </Link>
          <p className="max-w-sm text-label text-fg-secondary">
            Browse, select and buy books online. Free delivery on orders above{' '}
            {formatPrice(delivery.freeAbove)}.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-body">
          {navLinks.map((l) => (
            <Link key={l.to} to={l.to} className="text-fg-secondary hover:text-fg">
              {l.label}
            </Link>
          ))}
          <Link to={routes.checkout} className="text-fg-secondary hover:text-fg">
            Shopping Cart
          </Link>
        </nav>
      </div>
      <p className="border-t border-line px-4 py-4 text-center text-label text-fg-placeholder">
        © {new Date().getFullYear()} Book Worm. All prices in INR (₹).
      </p>
    </footer>
  );
}
