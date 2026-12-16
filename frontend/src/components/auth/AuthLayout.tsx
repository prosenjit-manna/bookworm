import type { ReactNode } from 'react';
import { routes } from '../../utils/routes';
import { TextLink } from '../ui/TextLink';

interface AuthLayoutProps {
  title: string;
  children: ReactNode;
  /** Links under the form, e.g. "New here? Create an account". */
  footer?: ReactNode;
}

/** Shared frame of the Login and Register pages, with the guest "Continue browsing" link. FR-MEM-03 */
export function AuthLayout({ title, children, footer }: Readonly<AuthLayoutProps>) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <h1 className="text-heading-lg font-light text-fg">{title}</h1>
      {children}
      {footer && <div className="text-body text-fg-secondary">{footer}</div>}
      <TextLink to={routes.home} className="text-body">
        Continue browsing as a guest
      </TextLink>
    </div>
  );
}
