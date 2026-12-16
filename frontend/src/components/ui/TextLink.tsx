import { Link, type LinkProps } from 'react-router';

/** Underlined inline link in the Carbon link colour. */
export function TextLink({ className = '', ...rest }: Readonly<LinkProps>) {
  return <Link className={`text-link underline hover:text-link-hover ${className}`} {...rest} />;
}
