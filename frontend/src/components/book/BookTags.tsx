import { Fragment } from 'react';
import type { Category } from '../../types';
import { routes } from '../../utils/routes';
import { TextLink } from '../ui/TextLink';

/** Genre tags as links, e.g. "Non-fiction, Self Help". FR-CAT-10 */
interface BookTagsProps {
  tags: Category[];
}

export function BookTags({ tags }: Readonly<BookTagsProps>) {
  return (
    <p className="text-label">
      {tags.map((tag, i) => (
        <Fragment key={tag.slug}>
          {i > 0 && <span className="text-fg-secondary">, </span>}
          <TextLink to={routes.category(tag.slug)}>{tag.name}</TextLink>
        </Fragment>
      ))}
    </p>
  );
}
