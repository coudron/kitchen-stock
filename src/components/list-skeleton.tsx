import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton({ rows = 4, className = "h-20" }: { rows?: number; className?: string }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`w-full rounded-xl ${className}`} />
      ))}
    </div>
  );
}
