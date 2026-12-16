import { useQuery } from '@apollo/client/react';
import { Link } from 'react-router';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { QueryFallback } from '../components/ui/QueryFallback';
import { toBrands, WRITERS_QUERY } from '../graphql/operations/catalog';
import { pluralize } from '../utils/format';
import { routes } from '../utils/routes';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * My Writers / browse by brand: every writer and publisher with a link to their books.
 * FR-CAT-04
 */
export function WritersPage() {
  const { data, error, refetch } = useQuery(WRITERS_QUERY);
  const header = (
    <>
      <Breadcrumb items={[{ label: 'Home', to: routes.home }, { label: 'My Writers' }]} />
      <h1 className="text-heading text-fg">My Writers</h1>
    </>
  );

  if (!data) {
    return (
      <div className="mx-auto flex max-w-content flex-col gap-8 px-4 py-6 lg:px-6">
        {header}
        <QueryFallback label="writers" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  const writers = toBrands(data.authors.items);
  const publishers = toBrands(data.publishers.items);

  return (
    <div className="mx-auto flex max-w-content flex-col gap-8 px-4 py-6 lg:px-6">
      {header}

      <section aria-labelledby="writers-heading" className="flex flex-col gap-4">
        <h2 id="writers-heading" className="text-heading-sm text-fg">
          Writers
        </h2>
        <ul className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {writers.map((w) => (
            <li key={w.slug} className="bg-layer">
              <Link
                to={routes.author(w.slug)}
                className="flex h-full items-center gap-4 p-4 hover:bg-layer-hover"
              >
                {w.photoUrl ? (
                  <img
                    src={w.photoUrl}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-layer-selected text-body text-fg"
                  >
                    {initials(w.name)}
                  </span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="text-body text-fg">{w.name}</span>
                  <span className="text-label text-fg-secondary">
                    {pluralize(w.bookCount, 'book')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="publishers-heading" className="flex flex-col gap-4">
        <h2 id="publishers-heading" className="text-heading-sm text-fg">
          Publishers
        </h2>
        <ul className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {publishers.map((p) => (
            <li key={p.slug} className="bg-layer">
              <Link
                to={routes.publisher(p.slug)}
                className="flex h-full flex-col p-4 hover:bg-layer-hover"
              >
                <span className="text-body text-fg">{p.name}</span>
                <span className="text-label text-fg-secondary">
                  {pluralize(p.bookCount, 'book')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
