"use client";

import { Check, ExternalLink, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useId, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { finishTrip, setCarted, setOneOffCarted } from "@/app/actions";
import { ItemPhoto } from "@/components/item-photo";
import { EditOneOffButton } from "@/components/shop/one-off-items";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import type { ShoppingItem } from "@/db/queries";
import { itemDetail, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Store = { id: number; name: string };
type Option = { id: number; name: string };
type Toggle = { item: ShoppingItem; carted: boolean; store: Store };

function applyToggle(items: ShoppingItem[], toggle: Toggle): ShoppingItem[] {
  return items.map((item) =>
    // Stock items and one-off items are numbered separately.
    item.id === toggle.item.id && item.kind === toggle.item.kind
      ? {
          ...item,
          carted: toggle.carted,
          cartedStoreId: toggle.carted ? toggle.store.id : null,
          cartedStoreName: toggle.carted ? toggle.store.name : null,
        }
      : item,
  );
}

const SAVE_ERROR = "Could not save. Check your connection and try again.";

export function ShoppingList({
  store,
  items,
  stores,
  categories,
}: {
  store: Store;
  items: ShoppingItem[];
  stores: Option[];
  categories: Option[];
}) {
  const [optimisticItems, toggle] = useOptimistic(items, applyToggle);
  const [, startTransition] = useTransition();
  const [finishing, startFinishing] = useTransition();
  const [showAlternates, setShowAlternates] = useState(false);
  const switchId = useId();

  const alternateCount = optimisticItems.filter((item) => item.alternate).length;
  // An alternate already in this cart stays visible even when the switch is off.
  const visible = optimisticItems.filter(
    (item) => !item.alternate || showAlternates || (item.carted && item.cartedStoreId === store.id),
  );
  const inThisCart = optimisticItems.filter((item) => item.carted && item.cartedStoreId === store.id);
  const cartedHere = inThisCart.length;
  const cartedOneOffs = inThisCart.filter((item) => item.kind === "oneOff").length;
  const cartedStock = cartedHere - cartedOneOffs;
  const doneCount = visible.filter((item) => item.carted).length;

  // Items arrive sorted in this store's aisle order, so grouping keeps that order.
  const groups: { key: string; name: string; items: ShoppingItem[] }[] = [];
  for (const item of visible) {
    const key = String(item.categoryId ?? "other");
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, name: item.categoryName ?? "Other", items: [item] });
  }

  function setInCart(item: ShoppingItem, carted: boolean) {
    startTransition(async () => {
      toggle({ item, carted, store });
      try {
        const save = item.kind === "oneOff" ? setOneOffCarted : setCarted;
        const result = await save(item.id, store.id, carted);
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  function finish() {
    startFinishing(async () => {
      try {
        const result = await finishTrip(store.id);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        const { restocked, oneOffs } = result.data;
        toast.success(
          [
            ...(restocked > 0 || oneOffs === 0 ? [`${plural(restocked, "item")} marked as restocked.`] : []),
            ...(oneOffs > 0 ? [`${plural(oneOffs, "one-off item")} bought.`] : []),
          ].join(" "),
        );
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  return (
    <>
      {visible.length > 0 ? (
        <div className="sticky top-14 z-20 border-b bg-background/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {doneCount} of {visible.length} in the cart
            </span>
            <span className="text-muted-foreground">
              {visible.length - doneCount === 0 ? "All found" : `${visible.length - doneCount} to go`}
            </span>
          </div>
          <Progress value={(doneCount / visible.length) * 100} className="mt-2 h-1.5" aria-label="Trip progress" />
        </div>
      ) : null}

      <div className="space-y-5 p-4">
        {alternateCount > 0 ? (
          <div className="flex items-center justify-between gap-4 rounded-xl border bg-card p-3">
            <Label htmlFor={switchId} className="flex-col items-start gap-0.5 leading-snug font-normal">
              <span className="font-medium">Also pick up items from other stores</span>
              <span className="text-xs text-muted-foreground">
                {plural(alternateCount, "item")} we usually buy elsewhere, but {store.name} carries{" "}
                {alternateCount === 1 ? "it" : "them"} too
              </span>
            </Label>
            <Switch id={switchId} checked={showAlternates} onCheckedChange={setShowAlternates} />
          </div>
        ) : null}

        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <PartyPopper className="mx-auto size-8 text-muted-foreground" aria-hidden />
            <p className="mt-3 font-medium">Nothing needed from {store.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Items show up here once an inventory count finds them running low, or when you add one-off items.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/inventory">Take inventory</Link>
            </Button>
          </div>
        ) : null}

        {groups.map((group) => (
          <section key={group.key} aria-label={group.name}>
            <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {group.name}
              <span className="text-xs font-normal normal-case tabular-nums">
                {group.items.filter((item) => item.carted).length}/{group.items.length}
              </span>
            </h2>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {group.items.map((item) => (
                <ShoppingRow
                  key={`${item.kind}-${item.id}`}
                  item={item}
                  store={store}
                  onToggle={setInCart}
                  action={
                    item.kind === "oneOff" ? (
                      <EditOneOffButton
                        item={{ id: item.id, name: item.name, storeId: item.usualStoreId, categoryId: item.categoryId }}
                        stores={stores}
                        categories={categories}
                      />
                    ) : null
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {cartedHere > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-2xl border-t bg-background/95 p-3 backdrop-blur">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="lg" className="h-12 w-full text-base" disabled={finishing}>
                {finishing
                  ? "Saving…"
                  : `Done shopping · ${cartedOneOffs > 0 ? "" : "restock "}${plural(cartedHere, "item")}`}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Finish this trip?</AlertDialogTitle>
                <AlertDialogDescription>
                  {cartedStock > 0
                    ? `The ${plural(cartedStock, "item")} in your cart will be marked as fully stocked and leave the shopping list. `
                    : ""}
                  {cartedOneOffs > 0
                    ? `The ${plural(cartedOneOffs, "one-off item")} you bought will be taken off the list for good. `
                    : ""}
                  Anything you could not find stays on the list.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep shopping</AlertDialogCancel>
                <AlertDialogAction onClick={finish}>Finish trip</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
      {/* Keeps the last rows clear of the fixed "Done shopping" bar. */}
      {cartedHere > 0 ? <div className="h-16" aria-hidden /> : null}
    </>
  );
}

function ShoppingRow({
  item,
  store,
  onToggle,
  action,
}: {
  item: ShoppingItem;
  store: Store;
  onToggle: (item: ShoppingItem, carted: boolean) => void;
  /** An extra button at the end of the row. */
  action: React.ReactNode;
}) {
  const detail = itemDetail(item.brand, item.size);
  const elsewhere = item.carted && item.cartedStoreId !== store.id;

  return (
    <li className="flex items-stretch">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.carted}
        onClick={() => onToggle(item, !item.carted)}
        className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:bg-accent active:bg-accent"
      >
        <span
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
            item.carted ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40",
          )}
        >
          {item.carted ? <Check className="size-4" strokeWidth={3} /> : null}
        </span>
        {item.kind === "stock" ? (
          <ItemPhoto src={item.photoUrl} alt="" className={cn("size-14", item.carted && "opacity-50")} sizes="112px" />
        ) : null}
        <span className={cn("min-w-0 flex-1", item.carted && "text-muted-foreground")}>
          <span className={cn("block leading-snug font-semibold wrap-anywhere", item.carted && "font-medium line-through")}>
            {item.name}
          </span>
          {detail ? <span className="block text-sm text-muted-foreground">{detail}</span> : null}
          {elsewhere ? (
            <span className="block text-xs text-muted-foreground">In the cart at {item.cartedStoreName}</span>
          ) : item.kind === "oneOff" ? (
            <span className="block text-xs text-muted-foreground">One-off item</span>
          ) : item.alternate ? (
            <span className="block text-xs text-muted-foreground">Usually from {item.usualStoreName}</span>
          ) : null}
          {item.notes ? <span className="block text-xs text-muted-foreground">{item.notes}</span> : null}
        </span>
        {item.needQty !== null ? (
          <span
            className={cn(
              "flex h-8 min-w-10 shrink-0 items-center justify-center rounded-md bg-secondary px-2 text-base font-semibold tabular-nums",
              item.carted && "text-muted-foreground",
            )}
            aria-label={`Quantity ${item.needQty}`}
          >
            ×{item.needQty}
          </span>
        ) : null}
      </button>
      {item.productUrl ? (
        <a
          href={item.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${item.name} on the ${store.name} website`}
          className="flex w-11 shrink-0 items-center justify-center border-l text-muted-foreground transition-colors outline-none hover:bg-accent/50 hover:text-foreground focus-visible:bg-accent"
        >
          <ExternalLink className="size-4" aria-hidden />
        </a>
      ) : null}
      {action}
    </li>
  );
}
