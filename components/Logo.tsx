/** Two brackets closing around one block: a latch. Same shapes as public/logo.svg. */
export function Logo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden>
      <path d="M3 6a3 3 0 0 1 6 0v17h13a3 3 0 0 1 0 6H6a3 3 0 0 1-3-3z" />
      <path d="M29 26a3 3 0 0 1-6 0V9H10a3 3 0 0 1 0-6h16a3 3 0 0 1 3 3z" opacity="0.55" />
      <rect x="12" y="12" width="8" height="8" rx="2" />
    </svg>
  );
}
