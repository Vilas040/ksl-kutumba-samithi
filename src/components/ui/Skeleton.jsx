export function SkeletonBox({ className = '' }) {
  return <div className={`ksl-skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

export function CardListSkeleton({ count = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-5 space-y-3 shadow-ksl-sm"
        >
          <div className="flex items-center gap-3">
            <SkeletonBox className="w-11 h-11 rounded-2xl shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-4 w-2/5" />
              <SkeletonBox className="h-3 w-1/4" />
            </div>
          </div>
          <SkeletonBox className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function PostFeedSkeleton({ count = 2 }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] overflow-hidden shadow-ksl-sm"
        >
          <div className="p-4 sm:p-5 flex items-center gap-3">
            <SkeletonBox className="w-10 h-10 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-4 w-36" />
              <SkeletonBox className="h-3 w-24" />
            </div>
          </div>
          <SkeletonBox className="w-full aspect-[4/3] rounded-none" />
          <div className="p-4 sm:p-5 space-y-2.5">
            <SkeletonBox className="h-4 w-3/4" />
            <SkeletonBox className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MemberGridSkeleton({ count = 6 }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      aria-busy="true"
      aria-label="Loading members"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 flex items-center gap-3.5 shadow-ksl-sm"
        >
          <SkeletonBox className="w-14 h-14 rounded-2xl shrink-0" />
          <div className="flex-1 space-y-2">
            <SkeletonBox className="h-4 w-32" />
            <SkeletonBox className="h-3 w-20" />
            <SkeletonBox className="h-3 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}
