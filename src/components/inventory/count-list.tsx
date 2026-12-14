"use client";

import { ArrowRight, Check, Minus, Plus, Store } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { markRestFullyStocked, setOnHand } from "@/app/actions";
import { ItemPhoto } from "@/components/item-photo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import type { InventoryItem } from "@/db/queries";
import { itemDetail } from "@/lib/format";
import { cn } from "@/lib/utils";

type Update = { type: "count"; id: number; qty: number } | { type: "fill-rest" };

function applyUpdate(items: InventoryItem[], update: Update): InventoryItem[] {
  if (update.type === "count") {
    return items.map((item) =>
      item.id === update.id ? { ...item, onHand: update.qty, counted: true } : item,
    );
  }
  return items.map((item) =>
    item.counted ? item : { ...item, onHand: Math.max(item.parQty, item.onHand ?? 0), counted: true },
  );
}

const SAVE_ERROR = "Could not save. Check your connection and try again.";

export function CountList({
  section,
  nextSection,
  items,
  notStocked,
}: {
  section: { id: number; name: string };
  nextSection: { id: number; name: string } | null;
  items: InventoryItem[];
  /** How many items in this section are set to keep 0 and so are not listed. */
  notStocked: number;
}) {
  const [optimisticItems, update] = useOptimistic(items, applyUpdate);
  const [, startTransition] = useTransition();
  const [zoomed, setZoomed] = useState<InventoryItem | null>(null);

  const countedCount = optimisticItems.filter((item) => item.counted).length;
  const remaining = optimisticItems.length - countedCount;
  const allCounted = optimisticItems.length > 0 && remaining === 0;

  function count(id: number, qty: number) {
    startTransition(async () => {
      update({ type: "count", id, qty });
      try {
        const result = await setOnHand(id, qty);
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  function fillRest() {
    startTransition(async () => {
      update({ type: "fill-rest" });
      try {
        const result = await markRestFullyStocked(section.id);
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  const nextButton = nextSection ? (
    <Button asChild size="lg" variant={allCounted || items.length === 0 ? "default" : "secondary"} className="h-12 w-full">
      <Link href={`/inventory/${nextSection.id}`}>
        Next: {nextSection.name} <ArrowRight aria-hidden />
      </Link>
    </Button>
  ) : (
    <Button asChild size="lg" variant={allCounted || items.length === 0 ? "default" : "secondary"} className="h-12 w-full">
      <Link href="/inventory">{allCounted ? "Finish" : "Back to all sections"}</Link>
    </Button>
  );

  const notStockedNote =
    notStocked === 1
      ? "1 item here is not stocked right now, so it is not on this list."
      : `${notStocked} items here are not stocked right now, so they are not on this list.`;

  if (items.length === 0) {
    return (
      <div className="space-y-3 p-4">
        <div className="rounded-xl border border-dashed p-8 text-center">
          {notStocked > 0 ? (
            <>
              <p className="font-medium">Nothing to count in {section.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {notStockedNote}
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link href="/manage">Open the stock list</Link>
              </Button>
            </>
          ) : (
            <>
              <p className="font-medium">Nothing is stocked in {section.name} yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add the items that should normally be kept here.
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link href={`/manage/items/new?section=${section.id}`}>Add an item</Link>
              </Button>
            </>
          )}
        </div>
        {nextButton}
      </div>
    );
  }

  return (
    <>
      <div className="sticky top-14 z-20 border-b bg-background/95 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">
            {countedCount} of {optimisticItems.length} counted
          </span>
          {allCounted ? (
            <span className="flex items-center gap-1 font-medium text-emerald-700">
              <Check className="size-4" aria-hidden /> Section done
            </span>
          ) : (
            <span className="text-muted-foreground">{remaining} to go</span>
          )}
        </div>
        <Progress
          value={(countedCount / optimisticItems.length) * 100}
          className="mt-2 h-1.5"
          aria-label="Section progress"
        />
      </div>

      <ul className="space-y-3 p-4">
        {optimisticItems.map((item) => (
          <ItemCard key={item.id} item={item} onCount={count} onZoom={setZoomed} />
        ))}
      </ul>

      <div className="space-y-3 px-4">
        {remaining > 0 ? (
          <Button variant="outline" size="lg" className="h-12 w-full" onClick={fillRest}>
            Mark the other {remaining} as fully stocked
          </Button>
        ) : null}
        {nextButton}
        {notStocked > 0 ? <p className="px-1 text-center text-xs text-muted-foreground">{notStockedNote}</p> : null}
      </div>

      <Dialog open={zoomed !== null} onOpenChange={(open) => !open && setZoomed(null)}>
        <DialogContent className="max-w-md">
          {zoomed ? (
            <>
              <DialogHeader>
                <DialogTitle>{zoomed.name}</DialogTitle>
                <DialogDescription>
                  {itemDetail(zoomed.brand, zoomed.size) || "No brand or size recorded"}
                </DialogDescription>
              </DialogHeader>
              <ItemPhoto
                src={zoomed.photoUrl}
                alt={zoomed.name}
                sizes="(max-width: 480px) 100vw, 420px"
                className="aspect-square size-auto w-full rounded-xl"
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ItemCard({
  item,
  onCount,
  onZoom,
}: {
  item: InventoryItem;
  onCount: (id: number, qty: number) => void;
  onZoom: (item: InventoryItem) => void;
}) {
  const detail = itemDetail(item.brand, item.size);
  const low = item.onHand !== null && item.onHand < item.parQty;

  return (
    <li className="rounded-xl border bg-card p-3">
      <div className="flex gap-3">
        {item.photoUrl ? (
          <button
            type="button"
            onClick={() => onZoom(item)}
            aria-label={`Enlarge photo of ${item.name}`}
            className="shrink-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ItemPhoto src={item.photoUrl} alt="" className="size-20" sizes="160px" />
          </button>
        ) : (
          <ItemPhoto src={null} alt="" className="size-20" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base leading-snug font-semibold">{item.name}</h2>
            {item.counted && low ? (
              <Badge variant="secondary" className="shrink-0 bg-amber-100 text-amber-900">
                Buy {item.parQty - (item.onHand ?? 0)}
              </Badge>
            ) : null}
          </div>
          {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
          {item.storeName ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Store className="size-3.5" aria-hidden /> {item.storeName}
            </p>
          ) : null}
          {item.notes ? <p className="mt-1 text-xs text-muted-foreground">{item.notes}</p> : null}
        </div>
      </div>

      <QuantityPicker item={item} onChange={(qty) => onCount(item.id, qty)} />

      <p className="mt-2 text-xs text-muted-foreground">
        We keep {item.parQty}.{" "}
        {item.counted ? (
          <span className="font-medium text-foreground">Counted.</span>
        ) : item.onHand !== null && item.checkedAt ? (
          <>
            Last count was {item.onHand} on <LocalDate iso={item.checkedAt} />. Tap to confirm or change.
          </>
        ) : (
          "Not counted yet."
        )}
      </p>
    </li>
  );
}

/** How many are in stock: one tap per option for small numbers, a stepper for large ones. */
function QuantityPicker({ item, onChange }: { item: InventoryItem; onChange: (qty: number) => void }) {
  const par = item.parQty;
  const value = item.onHand === null ? null : Math.min(item.onHand, par);

  function tone(option: number) {
    if (value !== option) return "bg-background hover:bg-accent";
    if (!item.counted) return "border-dashed border-foreground/50 bg-muted";
    if (option === 0) return "border-red-600 bg-red-600 text-white";
    if (option < par) return "border-amber-500 bg-amber-500 text-white";
    return "border-emerald-600 bg-emerald-600 text-white";
  }

  const optionClass =
    "flex h-12 items-center justify-center rounded-lg border text-base font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

  if (par <= 5) {
    const options = Array.from({ length: par + 1 }, (_, i) => i);
    return (
      <div
        role="group"
        aria-label={`How many ${item.name} are in stock`}
        className="mt-3 grid gap-2"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(optionClass, tone(option))}
          >
            {option === 0 ? "None" : option}
          </button>
        ))}
      </div>
    );
  }

  const current = value ?? 0;
  return (
    <div
      role="group"
      aria-label={`How many ${item.name} are in stock`}
      className="mt-3 grid grid-cols-[1fr_3rem_minmax(4.5rem,1.2fr)_3rem_1fr] gap-2"
    >
      <button type="button" aria-pressed={value === 0} onClick={() => onChange(0)} className={cn(optionClass, tone(0))}>
        None
      </button>
      <button
        type="button"
        aria-label="One fewer"
        disabled={current <= 0}
        onClick={() => onChange(current - 1)}
        className={cn(optionClass, "bg-background hover:bg-accent disabled:opacity-40")}
      >
        <Minus className="size-5" aria-hidden />
      </button>
      <div
        aria-live="polite"
        className={cn(
          optionClass,
          "tabular-nums",
          value === null || value === 0 || value === par ? "bg-muted/50 text-muted-foreground" : tone(value),
        )}
      >
        {value === null ? "?" : value} / {par}
      </div>
      <button
        type="button"
        aria-label="One more"
        disabled={current >= par}
        onClick={() => onChange(current + 1)}
        className={cn(optionClass, "bg-background hover:bg-accent disabled:opacity-40")}
      >
        <Plus className="size-5" aria-hidden />
      </button>
      <button type="button" aria-pressed={value === par} onClick={() => onChange(par)} className={cn(optionClass, tone(par))}>
        All {par}
      </button>
    </div>
  );
}

/** Dates are formatted in the viewer's own time zone, so the server text may differ. */
function LocalDate({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
    </time>
  );
}
