import type { ReactNode } from 'react';
import { routes } from '../../utils/routes';
import { TextLink } from './TextLink';

interface PageMessageProps {
  /** Small text above the title, e.g. "404". */
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}

/** Full-page message with a link back to the catalogue (404 and similar dead ends). */
export function PageMessage({ eyebrow, title, children }: Readonly<PageMessageProps>) {
  return (
    <div className="mx-auto flex max-w-content flex-col items-start gap-4 px-4 py-16">
      {eyebrow && <p className="text-label text-fg-secondary">{eyebrow}</p>}
      <h1 className="text-heading-lg font-light text-fg">{title}</h1>
      {children && <p className="text-body text-fg-secondary">{children}</p>}
      <TextLink to={routes.home} className="text-body">
        Back to all books
      </TextLink>
    </div>
  );
}
