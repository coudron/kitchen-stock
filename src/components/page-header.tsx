import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function PageHeader({
  title,
  backHref,
  backLabel = "Back",
  children,
}: {
  title: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Optional action shown on the right. */
  children?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-background/95 px-2 backdrop-blur">
      {backHref ? (
        <Link
          href={backHref}
          aria-label={backLabel}
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
      ) : (
        <span className="w-2" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
      {children ? <div className="flex shrink-0 items-center gap-2 pr-2">{children}</div> : null}
    </header>
  );
}
