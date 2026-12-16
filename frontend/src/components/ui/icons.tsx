// Small inline SVG icon set (Carbon-style, 16–20px). Decorative by default.

import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const base = ({ size = 20, ...rest }: IconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 32 32',
  fill: 'currentColor',
  'aria-hidden': true,
  focusable: false,
  ...rest,
});

export const MenuIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h24v2H4zM4 12h24v2H4zM4 18h24v2H4zM4 24h24v2H4z" />
  </svg>
);

export const CloseIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M17.41 16 24 9.41 22.59 8 16 14.59 9.41 8 8 9.41 14.59 16 8 22.59 9.41 24 16 17.41 22.59 24 24 22.59 17.41 16z" />
  </svg>
);

export const SearchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m29 27.59-7.55-7.56a11.02 11.02 0 1 0-1.41 1.41L27.59 29ZM4 13a9 9 0 1 1 9 9 9.01 9.01 0 0 1-9-9" />
  </svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M16 22 6 12l1.4-1.4 8.6 8.6 8.6-8.6L26 12z" />
  </svg>
);

export const CartIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="10" cy="28" r="2" />
    <circle cx="24" cy="28" r="2" />
    <path d="M28 7H5.82L5 2.8A1 1 0 0 0 4 2H0v2h3.18L7 23.2a1 1 0 0 0 1 .8h18v-2H8.82L8 18h18a1 1 0 0 0 1-.78l2-9A1 1 0 0 0 28 7m-2.8 9H7.62l-1.4-7h20.53Z" />
  </svg>
);

export const UserIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M16 8a5 5 0 1 0 5 5 5 5 0 0 0-5-5m0 8a3 3 0 1 1 3-3 3 3 0 0 1-3 3" />
    <path d="M16 2a14 14 0 1 0 14 14A14.016 14.016 0 0 0 16 2m-6 24.377V25a3.003 3.003 0 0 1 3-3h6a3.003 3.003 0 0 1 3 3v1.377a11.9 11.9 0 0 1-12 0m13.993-1.451A5.005 5.005 0 0 0 19 20h-6a5.005 5.005 0 0 0-4.992 4.926 12 12 0 1 1 15.985 0" />
  </svg>
);

export const StarIcon = ({ filled = true, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(p)}>
    {filled ? (
      <path d="m16 2-4.55 9.22-10.17 1.47 7.36 7.18L6.9 30l9.1-4.78L25.1 30l-1.74-10.13 7.36-7.17-10.17-1.48Z" />
    ) : (
      <path d="m16 6.52 2.76 5.58.46 1 1 .15 6.16.89-4.38 4.3-.75.73.18 1 1.05 6.13-5.51-2.89L16 23l-.94.49-5.51 2.85 1-6.13.18-1-.74-.77-4.42-4.35 6.16-.89 1-.15.46-1zM16 2l-4.55 9.22-10.17 1.47 7.36 7.18L6.9 30l9.1-4.78L25.1 30l-1.74-10.13 7.36-7.17-10.17-1.48Z" />
    )}
  </svg>
);

export const ArrowRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m18 6-1.43 1.39L24.15 15H4v2h20.15l-7.58 7.57L18 26l10-10z" />
  </svg>
);

export const BookmarkIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M24 2H8a2 2 0 0 0-2 2v26l10-5.06L26 30V4a2 2 0 0 0-2-2m0 24.75-7.1-3.59-.9-.45-.9.45L8 26.75V4h16Z" />
  </svg>
);

export const CheckmarkIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M13 24 4 15l1.41-1.41L13 21.17 26.59 7.59 28 9z" />
  </svg>
);

export const PaymentIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M28 6H4a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h24a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2m0 2v3H4V8ZM4 24V13h24v11Z" />
    <path d="M6 20h10v2H6z" />
  </svg>
);

export const CatalogIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M26 2H8a2 2 0 0 0-2 2v4H4v2h2v5H4v2h2v5H4v2h2v4a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2m0 26H8v-4h2v-2H8v-5h2v-2H8v-5h2V8H8V4h18Z" />
    <path d="M14 8h8v2h-8zM14 15h8v2h-8zM14 22h8v2h-8z" />
  </svg>
);

export const LanguageIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M18 19h6v2h-6zM18 15h12v2H18zM18 11h12v2H18zM14 21v-2H9v-2H7v2H2v2h8.215a8.6 8.6 0 0 1-2.216 3.977A9.3 9.3 0 0 1 6.552 23H4.333a10.9 10.9 0 0 0 2.145 3.297A14.7 14.7 0 0 1 3 28.127L3.702 30a16.4 16.4 0 0 0 4.29-2.336A16.5 16.5 0 0 0 12.299 30L13 28.127A14.7 14.7 0 0 1 9.523 26.3a11.6 11.6 0 0 0 2.729-5.3Z" />
  </svg>
);

export const CurrencyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M21 12v-2h-4V7h-2v3h-2a2.002 2.002 0 0 0-2 2v3a2.002 2.002 0 0 0 2 2h6v3h-8v2h4v3h2v-3h2a2.002 2.002 0 0 0 2-2v-3a2.002 2.002 0 0 0-2-2h-6v-3Z" />
  </svg>
);

export const SunIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M16 12a4 4 0 1 1-4 4 4 4 0 0 1 4-4m0-2a6 6 0 1 0 6 6 6 6 0 0 0-6-6M15 2h2v5h-2zM25.4 5.2l1.4 1.4-3.5 3.5-1.4-1.4zM25 15h5v2h-5zM23.3 21.9l3.5 3.5-1.4 1.4-3.5-3.5zM15 25h2v5h-2zM8.7 21.9l1.4 1.4-3.5 3.5-1.4-1.4zM2 15h5v2H2zM6.6 5.2l3.5 3.5-1.4 1.4-3.5-3.5z" />
  </svg>
);

export const MoonIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M13.5 5.29a11 11 0 1 0 13.21 13.2A10 10 0 0 1 13.5 5.29m-1.5 22.2A9 9 0 0 1 10.12 8.65a12 12 0 0 0 13.24 13.24A9 9 0 0 1 12 27.49" />
  </svg>
);

export const LogoutIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 30h12a2 2 0 0 0 2-2v-3h-2v3H6V4h12v3h2V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v24a2 2 0 0 0 2 2" />
    <path d="M20.59 20.59 24.17 17H10v-2h14.17l-3.58-3.59L22 10l6 6-6 6z" />
  </svg>
);

export const ArrowUpIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M16 4 6 14l1.41 1.41L15 7.83V28h2V7.83l7.59 7.58L26 14z" />
  </svg>
);

export const ArrowDownIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M24.59 16.59 17 24.17V4h-2v20.17l-7.59-7.58L6 18l10 10 10-10z" />
  </svg>
);

/** Unsorted column (both directions). */
export const ArrowsVerticalIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m27.6 20.6-4.6 4.6V2h-2v23.2l-4.6-4.6L15 22l7 7 7-7zM10 2 3 9l1.4 1.4L9 5.8V29h2V5.8l4.6 4.6L17 9z" />
  </svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M10 16 20 6l1.4 1.4-8.6 8.6 8.6 8.6L20 26z" />
  </svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M22 16 12 26l-1.4-1.4 8.6-8.6-8.6-8.6L12 6z" />
  </svg>
);

/** Plus sign, e.g. "Add book". */
export const AddIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M17 15V8h-2v7H8v2h7v7h2v-7h7v-2z" />
  </svg>
);

/** Arrow up into a tray: choose a file to upload. */
export const UploadIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m6 18 1.41 1.41L15 11.83V30h2V11.83l7.59 7.58L26 18 16 8 6 18zM6 8V4h20v4h2V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v4z" />
  </svg>
);

/** Arrow out of a box: opens a page in the shop. */
export const LaunchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M26 28H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10v2H6v20h20V16h2v10a2 2 0 0 1-2 2" />
    <path d="M20 2v2h6.59L18 12.59 19.41 14 28 5.41V12h2V2z" />
  </svg>
);
