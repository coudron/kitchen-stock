"use client";

import { ChevronRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StockListItem } from "@/db/queries";
import { itemDetail, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StockBrowser({
  sections,
  items,
}: {
  sections: { id: number; name: string }[];
  items: StockListItem[];
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = q
    ? items.filter((item) =>
        [item.name, item.brand, item.storeName, item.categoryName].some((text) => text?.toLowerCase().includes(q)),
      )
    : items;

  if (sections.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">Start with your kitchen sections</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Add places like Fridge, Freezer and Pantry, then add the items each one should hold.
        </p>
        <Button asChild className="mt-4">
          <Link href="/manage/sections">Add sections</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {items.length > 5 ? (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search items, brands or stores"
            aria-label="Search the stock list"
            className="h-10 pl-9"
          />
        </div>
      ) : null}

      {q && matches.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing matches “{query.trim()}”.</p>
      ) : null}

      {sections.map((section) => {
        const sectionItems = matches.filter((item) => item.sectionId === section.id);
        if (q && sectionItems.length === 0) return null;
        return (
          <section key={section.id} aria-label={section.name}>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                {section.name}
                <span className="ml-2 text-xs font-normal normal-case">{plural(sectionItems.length, "item")}</span>
              </h2>
              <Button asChild variant="ghost" size="sm" className="-mr-2">
                <Link href={`/manage/items/new?section=${section.id}`}>
                  <Plus aria-hidden /> Add
                </Link>
              </Button>
            </div>
            {sectionItems.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                No items in this section yet.
              </p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {sectionItems.map((item) => {
                  const detail = itemDetail(item.brand, item.size);
                  const notStocked = item.parQty === 0;
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/manage/items/${item.id}`}
                        className="flex items-center gap-3 p-3 transition-colors hover:bg-accent/50 active:bg-accent"
                      >
                        <ItemPhoto
                          src={item.photoUrl}
                          alt=""
                          className={cn("size-14", notStocked && "opacity-50")}
                          sizes="112px"
                        />
                        <div className="min-w-0 flex-1">
                          <p className={cn("truncate leading-snug font-semibold", notStocked && "text-muted-foreground")}>
                            {item.name}
                          </p>
                          {detail ? <p className="truncate text-sm text-muted-foreground">{detail}</p> : null}
                          <p className="truncate text-xs text-muted-foreground">
                            {notStocked ? "Not stocked now" : `Keep ${item.parQty}`}
                            {item.storeName ? ` · ${item.storeName}` : " · No store set"}
                            {item.categoryName ? ` · ${item.categoryName}` : ""}
                          </p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
