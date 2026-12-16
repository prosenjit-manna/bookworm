import type { ReactNode } from 'react';

interface StatusScreenProps {
  title: string;
  children?: ReactNode;
  /** Buttons or links, e.g. Try again. */
  actions?: ReactNode;
}

/**
 * Full-page message shown outside the normal layout (app start-up, API down,
 * unexpected errors). NFR-05
 */
export function StatusScreen({ title, children, actions }: Readonly<StatusScreenProps>) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-fg">
      <div className="flex max-w-md flex-col items-start gap-4">
        <p className="text-body font-semibold text-fg">Book Worm</p>
        <h1 className="text-heading-lg font-light text-fg">{title}</h1>
        {children && <div className="text-body text-fg-secondary">{children}</div>}
        {actions}
      </div>
    </div>
  );
}
