import type { ReactNode } from "react";

const pizza = (
  <>
    <ellipse cx="100" cy="84" rx="72" ry="44" />
    <ellipse cx="100" cy="82" rx="58" ry="33" />
    <path d="M100 82 58 60M100 82l46-20M100 82v33" />
    <circle cx="82" cy="96" r="5" />
    <circle cx="124" cy="92" r="5" />
    <circle cx="100" cy="62" r="5" />
  </>
);

const art: Record<string, ReactNode> = {
  starters: (
    <>
      <path d="M42 106a58 58 0 0 1 116 0z" />
      <circle cx="100" cy="41" r="6" />
      <path d="M28 119h144M60 92a40 40 0 0 1 22-26" />
    </>
  ),
  burgers: (
    <>
      <path d="M50 72c0-26 22-42 50-42s50 16 50 42z" />
      <path d="M78 52h5M100 44h5M118 55h5" />
      <path d="M46 83q9 9 18 0t18 0 18 0 18 0 18 0 18 0" />
      <rect x="48" y="95" width="104" height="14" rx="7" />
      <path d="M52 119h96v3a12 12 0 0 1-12 12H64a12 12 0 0 1-12-12z" />
    </>
  ),
  wraps: (
    <g transform="rotate(-28 100 82)">
      <path d="M56 56h72a26 26 0 0 1 0 52H56" />
      <ellipse cx="56" cy="82" rx="14" ry="26" />
      <path d="M52 72q8 5 4 10t4 11" />
      <path d="M92 56q-14 26 4 52M118 56q-14 26 4 52" />
    </g>
  ),
  sandos: (
    <>
      <path d="M34 92 96 36a8 8 0 0 1 10 0l60 56z" />
      <path d="M36 103q9 8 18 0t18 0 18 0 18 0 18 0 18 0 18 0" />
      <path d="M34 114h132v10a6 6 0 0 1-6 6H40a6 6 0 0 1-6-6z" />
    </>
  ),
  pastas: (
    <>
      <path d="M34 80h132c0 30-26 50-66 50S34 110 34 80z" />
      <path d="M52 80q4-26 24-24t18 24M84 80q4-36 26-32t18 32M118 80q6-22 20-18t10 18" />
      <path d="M76 138h48" />
    </>
  ),
  broast: (
    <>
      <path d="M86 104c-20-8-22-36-4-54s50-20 62-2-2 44-22 54c-13 6-25 6-36 2z" />
      <path d="m88 98-24 22a8 8 0 1 0-8 9 8 8 0 1 0 12 3l25-26" />
      <path d="M106 56q12-8 22 0M98 74q6-6 12-6" />
    </>
  ),
  "classic-pizzas": pizza,
  "premium-pizzas": pizza,
  chillers: (
    <>
      <path d="M66 44h68l-8 86a6 6 0 0 1-6 5H80a6 6 0 0 1-6-5z" />
      <path d="M69 66h62M108 44l10-26h14" />
      <circle cx="98" cy="92" r="14" />
      <path d="M98 78v28M84 92h28" />
    </>
  ),
  "ice-shakes": (
    <>
      <path d="M66 62h68l-8 68a6 6 0 0 1-6 5H80a6 6 0 0 1-6-5z" />
      <path d="M68 62q-4-14 12-16 0-14 16-14 4-10 10-14 0 10 6 15 12 4 10 14 14 2 10 15" />
      <path d="M80 46q18 8 40 0M72 84q10 10 18 0t18 0 20 0" />
    </>
  ),
};

/** Category line drawing used while an item has no approved photo. */
export function PlaceholderArt({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 200 160"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {art[category] ?? art.starters}
    </svg>
  );
}
