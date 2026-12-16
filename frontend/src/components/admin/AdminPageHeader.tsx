import type { ReactNode } from 'react';

interface AdminPageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Buttons at the right, e.g. "Add book". */
  actions?: ReactNode;
}

/** Title row of an Admin Console screen: the page's h1, a short description and actions. */
export function AdminPageHeader({ title, description, actions }: Readonly<AdminPageHeaderProps>) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-heading-lg font-light text-fg">{title}</h1>
        {description && <p className="text-body text-fg-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
