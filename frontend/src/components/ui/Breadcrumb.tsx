import { Fragment } from 'react';
import { Link } from 'react-router';

interface Crumb {
  label: string;
  to?: string;
}

/** "Home / Non-Fiction / Self Help". FR-PDP-02 */
interface BreadcrumbProps {
  items: Crumb[];
}

export function Breadcrumb({ items }: Readonly<BreadcrumbProps>) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 text-body">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <Fragment key={`${item.label}-${i}`}>
              <li>
                {item.to && !last ? (
                  <Link to={item.to} className="text-link hover:text-link-hover hover:underline">
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current={last ? 'page' : undefined} className="text-fg">
                    {item.label}
                  </span>
                )}
              </li>
              {!last && (
                <li aria-hidden="true" className="text-fg-secondary">
                  /
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
