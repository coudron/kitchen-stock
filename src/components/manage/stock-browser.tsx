"use client";

import { ChevronRight, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { ItemFormFields } from "@/components/manage/item-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { StockListItem } from "@/db/queries";
import { itemDetail, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Option = { id: number; name: string };

/**
 * Items are added and edited in a dialog on top of the list, so the list keeps
 * its place. Which item is open is kept here rather than in the URL: a URL that
 * differs from the list's own makes the router rebuild the page (and jump to
 * the top) when a save refreshes it.
 */
type DialogTarget = { item: number | "new"; sectionId?: number };

let dialogTarget: DialogTarget | null = null;
/**
 * Whether the current history entry is the extra one added for the open dialog.
 * Kept here, not in `history.state`: the router rewrites that state whenever a
 * save refreshes the page.
 */
let onDialogEntry = false;
/** True from asking the browser to step back off that entry until it has. */
let steppingBack = false;
let stepCount = 0;
/** A dialog asked for during that step back. It opens once the step has landed. */
let openAfterStep: DialogTarget | null = null;
const dialogListeners = new Set<() => void>();

function setDialogTarget(next: DialogTarget | null) {
  dialogTarget = next;
  for (const listener of dialogListeners) listener();
}

function subscribeToDialog(listener: () => void) {
  dialogListeners.add(listener);
  return () => {
    dialogListeners.delete(listener);
  };
}

function openItemDialog(target: DialogTarget) {
  // History cannot be added to while the browser is still stepping back.
  if (steppingBack) {
    openAfterStep = target;
    return;
  }
  // An extra history entry at the same address, so the phone's back gesture
  // closes the dialog instead of leaving the stock list.
  if (!onDialogEntry) {
    window.history.pushState(null, "");
    onDialogEntry = true;
  }
  setDialogTarget(target);
}

function closeItemDialog() {
  if (dialogTarget === null) return;
  setDialogTarget(null);
  if (onDialogEntry) {
    onDialogEntry = false;
    steppingBack = true;
    const step = ++stepCount;
    window.history.back();
    // The step normally lands within a few milliseconds. Should it never be
    // reported, stop waiting, so that items can still be opened.
    window.setTimeout(() => {
      if (steppingBack && step === stepCount) onHistoryMove();
    }, 1000);
  }
}

/** The browser moved through history: by our own step back, or by the person's back gesture. */
function onHistoryMove() {
  if (steppingBack) {
    steppingBack = false;
    const next = openAfterStep;
    openAfterStep = null;
    if (next) openItemDialog(next);
    return;
  }
  onDialogEntry = false;
  setDialogTarget(null);
}

/** The "Add item" button in the page header. */
export function AddItemButton() {
  return (
    <Button size="sm" onClick={() => openItemDialog({ item: "new" })}>
      <Plus aria-hidden /> Add item
    </Button>
  );
}

export function StockBrowser({
  sections,
  stores,
  categories,
  items,
}: {
  sections: Option[];
  stores: Option[];
  categories: Option[];
  items: StockListItem[];
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = q
    ? items.filter((item) =>
        [item.name, item.brand, item.storeName, item.categoryName].some((text) => text?.toLowerCase().includes(q)),
      )
    : items;

  return (
    <div className="space-y-5">
      <ItemDialog sections={sections} stores={stores} categories={categories} items={items} />

      {sections.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="font-medium">Start with your kitchen sections</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add places like Fridge, Freezer and Pantry, then add the items each one should hold.
          </p>
          <Button asChild className="mt-4">
            <Link href="/manage/sections">Add sections</Link>
          </Button>
        </div>
      ) : null}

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
              <Button variant="ghost" size="sm" className="-mr-2" onClick={() => openItemDialog({ item: "new", sectionId: section.id })}>
                <Plus aria-hidden /> Add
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
                      <button
                        type="button"
                        onClick={() => openItemDialog({ item: item.id })}
                        className="flex w-full items-center gap-3 p-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent active:bg-accent"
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
                      </button>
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

/** The add / edit form, shown on top of the list. */
function ItemDialog({
  sections,
  stores,
  categories,
  items,
}: {
  sections: Option[];
  stores: Option[];
  categories: Option[];
  items: StockListItem[];
}) {
  const target = useSyncExternalStore(
    subscribeToDialog,
    () => dialogTarget,
    () => null,
  );
  const adding = target?.item === "new";
  const item = target && !adding ? (items.find((other) => other.id === target.item) ?? null) : null;
  // An item that was just deleted is no longer on the list, and its dialog goes with it.
  const open = adding || item !== null;
  const requestedSection = target?.sectionId;
  const defaultSectionId =
    requestedSection !== undefined && sections.some((section) => section.id === requestedSection)
      ? requestedSection
      : null;

  useEffect(() => {
    window.addEventListener("popstate", onHistoryMove);
    return () => window.removeEventListener("popstate", onHistoryMove);
  }, []);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) closeItemDialog();
      }}
    >
      <DialogContent
        showCloseButton={false}
        // A stray tap beside the form must not throw away what was typed.
        onInteractOutside={(event) => event.preventDefault()}
        className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:top-[50%] sm:left-[50%] sm:h-auto sm:max-h-[min(92dvh,60rem)] sm:max-w-xl sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-xl sm:border"
      >
        <div className="flex h-14 shrink-0 items-center gap-1 border-b pr-2 pl-4">
          <DialogTitle className="min-w-0 flex-1 truncate">{adding ? "Add item" : "Edit item"}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="size-10 text-muted-foreground" aria-label="Close">
              <X className="size-5" aria-hidden />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">
          {adding ? "Add an item to the stock list." : "Change this item on the stock list."}
        </DialogDescription>
        <div
          data-item-dialog-scroll
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          {open ? (
            <ItemFormFields
              key={item ? item.id : `new-${defaultSectionId}`}
              item={item}
              defaultSectionId={defaultSectionId}
              sections={sections}
              stores={stores}
              categories={categories}
              onDone={closeItemDialog}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
