import type { ReactNode } from 'react';

/**
 * Navy, book-themed backdrop behind the payment and confirmation modals.
 * The wireframe uses an illustration; this draws simple shapes in CSS/SVG instead.
 */
interface IllustratedBackdropProps {
  children: ReactNode;
}

export function IllustratedBackdrop({ children }: Readonly<IllustratedBackdropProps>) {
  return (
    <div className="relative flex min-h-[calc(100vh-var(--spacing-header))] items-center justify-center overflow-hidden bg-illustration px-4 py-12">
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect
          x="170"
          y="80"
          width="230"
          height="300"
          rx="10"
          className="fill-art-copper"
          transform="rotate(-25 285 230)"
        />
        <rect
          x="215"
          y="150"
          width="90"
          height="60"
          className="fill-art-red"
          transform="rotate(-25 285 230)"
        />
        <rect x="760" y="-40" width="150" height="260" rx="8" className="fill-art-navy" />
        <rect x="120" y="560" width="320" height="70" rx="6" className="fill-art-gold" />
        <rect x="150" y="500" width="280" height="70" rx="6" className="fill-art-blue" />
        <path
          d="M640 640c80-90 200-90 280 0 80-90 200-90 280 0v200H640z"
          className="fill-art-sand"
        />
        <circle cx="1080" cy="40" r="90" className="fill-art-rust" />
        <path
          d="M60 110c60-60 140 30 210-40"
          className="stroke-art-gold"
          strokeWidth="5"
          fill="none"
        />
        <path
          d="M880 330c60 40 120-40 190 10s60 120 120 80"
          className="stroke-art-gold"
          strokeWidth="5"
          fill="none"
        />
        <rect
          x="620"
          y="110"
          width="26"
          height="26"
          className="fill-art-gold"
          transform="rotate(45 633 123)"
        />
        <rect
          x="540"
          y="250"
          width="22"
          height="22"
          className="fill-art-rust"
          transform="rotate(45 551 261)"
        />
        <rect
          x="1000"
          y="190"
          width="20"
          height="20"
          className="fill-art-rust"
          transform="rotate(20 1010 200)"
        />
      </svg>
      <div className="relative w-full max-w-3xl">{children}</div>
    </div>
  );
}
