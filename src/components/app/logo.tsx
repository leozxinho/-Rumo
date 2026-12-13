import { useId } from "react";
import clsx from "clsx";

/** Marca do Rumo: um caminho que sai de um ponto e vira seta. Mesmo desenho de src/app/icon.svg. */
export function Logo({ className, animated = false }: { className?: string; animated?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={clsx("size-6 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B7CFF" />
          <stop offset="1" stopColor="#45D6B5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id})`} />
      <g fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 44c5 0 7-6 11-11s8-9 14-12" pathLength={1} className={animated ? "logo-trail" : undefined} />
        <path d="M36.5 19.5H46v9.5" pathLength={1} className={animated ? "logo-head" : undefined} />
      </g>
      <circle cx="19" cy="44" r="4.5" fill="#fff" className={animated ? "logo-dot" : undefined} />
    </svg>
  );
}
