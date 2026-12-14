import { ChevronRight, LayoutGrid, Plus, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { StockBrowser } from "@/components/manage/stock-browser";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getStockList } from "@/db/queries";

export const metadata: Metadata = { title: "Stock list" };

export default function ManagePage() {
  return (
    <>
      <PageHeader title="Stock list" backHref="/" backLabel="Home">
        <Button asChild size="sm">
          <Link href="/manage/items/new">
            <Plus aria-hidden /> Add item
          </Link>
        </Button>
      </PageHeader>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <SetupLink href="/manage/sections" icon={<LayoutGrid className="size-5" aria-hidden />} label="Kitchen sections" />
          <SetupLink href="/manage/stores" icon={<Store className="size-5" aria-hidden />} label="Stores and aisles" />
        </div>
        <Suspense fallback={<ListSkeleton rows={5} />}>
          <StockList />
        </Suspense>
      </div>
    </>
  );
}

function SetupLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-xl border bg-card p-3 text-sm font-medium transition-colors hover:bg-accent/50 active:bg-accent"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

async function StockList() {
  const { sections, items } = await getStockList();
  return <StockBrowser sections={sections} items={items} />;
}
