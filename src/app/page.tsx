import { ChevronRight, ClipboardCheck, ListChecks, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getHomeSummary } from "@/db/queries";

export default function HomePage() {
  return (
    <div className="space-y-6 p-4 pt-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Kitchen Stock</h1>
        <p className="mt-1 text-muted-foreground">What would you like to do?</p>
      </header>

      <nav aria-label="Tasks" className="space-y-3">
        <TaskLink
          href="/inventory"
          icon={<ClipboardCheck className="size-6" aria-hidden />}
          title="Take inventory"
          description="Go section by section and tap what is in stock."
        />
        <TaskLink
          href="/shop"
          icon={<ShoppingCart className="size-6" aria-hidden />}
          title="Go shopping"
          description="A list for each store, sorted by aisle."
        />
        <TaskLink
          href="/manage"
          icon={<ListChecks className="size-6" aria-hidden />}
          title="Edit the stock list"
          description="Items, photos, sections and stores."
        />
      </nav>

      <Suspense fallback={<Skeleton className="h-24 w-full rounded-xl" />}>
        <Summary />
      </Suspense>
    </div>
  );
}

function TaskLink({
  href,
  icon,
  title,
  description,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50 active:bg-accent"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

async function Summary() {
  const summary = await getHomeSummary();

  if (summary.total === 0) {
    return (
      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        The stock list is empty. Start by adding the items you always want to have in the house.
      </p>
    );
  }

  return (
    <dl className="grid grid-cols-3 divide-x rounded-xl border bg-card text-center">
      <Stat value={summary.stocked} label={summary.stocked === 1 ? "item stocked" : "items stocked"} />
      <Stat value={summary.need} label="to buy" tone={summary.need > 0 ? "text-amber-600" : undefined} />
      <Stat value={summary.uncounted} label="never counted" />
    </dl>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <div className="flex flex-col-reverse px-2 py-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
