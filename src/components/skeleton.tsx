/**
 * Loading placeholders in brand surfaces. They pulse unless the user
 * prefers reduced motion.
 */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-input bg-divider motion-reduce:animate-none ${className}`}
    />
  );
}

/** A card-shaped placeholder with a few lines inside. */
export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-card border border-divider bg-surface p-4 shadow-xs"
    >
      <SkeletonBlock className="h-5 w-2/5" />
      {Array.from({ length: lines }, (_, i) => (
        <SkeletonBlock
          key={i}
          className={`mt-3 h-4 ${i % 2 === 0 ? "w-3/5" : "w-4/5"}`}
        />
      ))}
    </div>
  );
}

/** Wraps a skeleton page so screen readers hear one "Loading" message. */
export function LoadingShell({
  children,
  className = "mx-auto max-w-2xl",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Loading</span>
      {children}
    </div>
  );
}
