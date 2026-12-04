export const SkeletonLines = ({ lines = 3 }: { lines?: number }) => (
  <>
    <span aria-hidden="true" className="sk sk-title" />
    {Array.from({ length: lines }, (_, index) => (
      <span key={index} aria-hidden="true" className="sk sk-line" />
    ))}
  </>
);

export const SkeletonCard = ({ className = "", lines = 3 }: { className?: string; lines?: number }) => (
  <div aria-busy="true" className={`card skeleton-card ${className}`}>
    <SkeletonLines lines={lines} />
    <span className="sr-only">Loading</span>
  </div>
);
