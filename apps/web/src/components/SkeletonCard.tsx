export const SkeletonCard = ({ className = "" }: { className?: string }) => (
  <div aria-busy="true" className={`card skeleton-card ${className}`}>
    <span className="sr-only">Loading</span>
  </div>
);
