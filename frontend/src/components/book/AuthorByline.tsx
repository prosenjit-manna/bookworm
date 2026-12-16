import type { Author } from '../../types';
import { routes } from '../../utils/routes';
import { TextLink } from '../ui/TextLink';

interface AuthorBylineProps {
  author: Pick<Author, 'slug' | 'name'>;
  className?: string;
}

/** "by Daniel Reed", linking to the author's books. FR-PDP-03 */
export function AuthorByline({ author, className = 'text-label' }: Readonly<AuthorBylineProps>) {
  return (
    <p className={`text-fg-secondary ${className}`}>
      by <TextLink to={routes.author(author.slug)}>{author.name}</TextLink>
    </p>
  );
}
