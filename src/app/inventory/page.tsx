import { Check, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { ListSkeleton } from "@/components/list-skeleton";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getSectionsWithProgress } from "@/db/queries";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Take inventory" };

export default function InventoryPage() {
  return (
    <>
      <PageHeader title="Take inventory" backHref="/" backLabel="Home" />
      <div className="space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          Pick a section of the kitchen, then tap how many of each item is there.
        </p>
        <Suspense fallback={<ListSkeleton rows={4} className="h-24" />}>
          <SectionList />
        </Suspense>
      </div>
    </>
  );
}

async function SectionList() {
  const sections = await getSectionsWithProgress();

  if (sections.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">No kitchen sections yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Add sections like Fridge or Pantry to start building the stock list.
        </p>
        <Button asChild className="mt-4">
          <Link href="/manage/sections">Add sections</Link>
        </Button>
      </div>
    );
  }

  // Once any section has a photo, every card gets a photo slot so the names stay lined up.
  const showPhotos = sections.some((section) => section.photoUrl);

  return (
    <ul className="space-y-3">
      {sections.map((section) => {
        const done = section.itemCount > 0 && section.countedCount === section.itemCount;
        return (
          <li key={section.id}>
            <Link
              href={`/inventory/${section.id}`}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50 active:bg-accent"
            >
              {showPhotos ? <ItemPhoto src={section.photoUrl} alt="" className="size-20" sizes="160px" /> : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-lg font-semibold">{section.name}</h2>
                      {done ? (
                        <span className="flex size-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                          <Check className="size-3.5" strokeWidth={3} aria-label="All counted" />
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {section.itemCount === 0
                        ? section.notStockedCount > 0
                          ? "Nothing to count right now"
                          : "No items yet"
                        : `${section.countedCount} of ${section.itemCount} counted`}
                    </p>
                  </div>
                  {section.needCount > 0 ? (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-900">
                      {plural(section.needCount, "item")} low
                    </Badge>
                  ) : null}
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </div>
                {section.itemCount > 0 ? (
                  <Progress
                    value={(section.countedCount / section.itemCount) * 100}
                    className="mt-3 h-1.5"
                    aria-label={`${section.name} progress`}
                  />
                ) : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
