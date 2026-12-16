"use client";

import { ChevronRight, Pencil, Plus } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { addOneOffItems, deleteOneOffItem, saveOneOffItem } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { OneOffItem } from "@/db/queries";
import { plural } from "@/lib/format";
import { ONE_OFF_MAX_LENGTH, splitLines } from "@/lib/one-off";

type Option = { id: number; name: string };
type Editable = { id: number; name: string; storeId: number | null; categoryId: number | null };

const SAVE_ERROR = "Could not save. Check your connection and try again.";
const NONE = "none";
/** Near the top of the screen, so a phone's keyboard does not cover the buttons. */
const DIALOG_POSITION = "top-4 max-h-[calc(100dvh-2rem)] translate-y-0 overflow-y-auto p-5 sm:top-[15%]";

/**
 * Open or closed, for a dialog on a page that Next keeps alive after you leave
 * it. Closes when the page is left (the back gesture, say), or the dialog would
 * be there again on the next visit.
 */
function useDialogOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => () => setOpen(false), []);
  return [open, setOpen] as const;
}

/** Opens the box for adding things to buy once. `storeId` is the store they start out on; null is any store. */
export function AddOneOffButton({
  stores,
  storeId,
  label = "Add item",
  variant,
  className,
}: {
  stores: Option[];
  storeId: number | null;
  label?: string;
  variant?: "default" | "outline";
  className?: string;
}) {
  const [open, setOpen] = useDialogOpen();
  // Kept here rather than in the form, so leaving the page by accident does not lose a pasted recipe.
  const [text, setText] = useState("");

  function change(next: boolean) {
    setOpen(next);
    if (!next) setText("");
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button size="sm" variant={variant} className={className}>
          <Plus aria-hidden /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent
        className={DIALOG_POSITION}
        // A stray tap beside the box must not throw away a pasted recipe.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="text-left">
          <DialogTitle>Add one-off items</DialogTitle>
          <DialogDescription>
            For a recipe or anything else you need once. They leave the list when you have bought them.
          </DialogDescription>
        </DialogHeader>
        <AddForm stores={stores} defaultStoreId={storeId} text={text} setText={setText} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddForm({
  stores,
  defaultStoreId,
  text,
  setText,
  onDone,
}: {
  stores: Option[];
  defaultStoreId: number | null;
  text: string;
  setText: (text: string) => void;
  onDone: () => void;
}) {
  const formId = useId();
  const [storeId, setStoreId] = useState(defaultStoreId);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const count = splitLines(text).length;

  function add() {
    if (count === 0) {
      setError("Type what you need first.");
      return;
    }
    setError(null);
    startSaving(async () => {
      try {
        const result = await addOneOffItems(text, storeId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(`${plural(result.data.added, "item")} added to the shopping list.`);
        onDone();
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`${formId}-text`}>What do you need? One per line</Label>
        <Textarea
          id={`${formId}-text`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"2 cans coconut milk\n1 lb shrimp\nFresh basil"}
          autoCapitalize="sentences"
          rows={5}
          className="max-h-[40dvh] min-h-32"
        />
      </div>
      <OptionSelect
        id={`${formId}-store`}
        label="Where will you buy it?"
        noneLabel="Any store"
        options={stores}
        value={storeId}
        onChange={setStoreId}
      />
      <FormError message={error} />
      <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={saving}>
        {saving ? "Adding…" : count > 1 ? `Add ${count} items` : "Add to shopping list"}
      </Button>
    </form>
  );
}

/** The one-off items waiting to be bought, on the page where you choose a store. Tap one to change it. */
export function OneOffList({
  items,
  stores,
  categories,
}: {
  items: OneOffItem[];
  stores: Option[];
  categories: Option[];
}) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {items.map((item) => (
        <li key={item.id}>
          <EditOneOffDialog item={item} stores={stores} categories={categories}>
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent active:bg-accent"
            >
              <span className="min-w-0 flex-1">
                <span className="block leading-snug font-medium wrap-anywhere">{item.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {item.cartedStoreName
                    ? `In the cart at ${item.cartedStoreName}`
                    : `${item.storeName ?? "Any store"} · ${item.categoryName ?? "No department"}`}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </EditOneOffDialog>
        </li>
      ))}
    </ul>
  );
}

/** The pencil beside a one-off item on a store's shopping list. */
export function EditOneOffButton({
  item,
  stores,
  categories,
}: {
  item: Editable;
  stores: Option[];
  categories: Option[];
}) {
  return (
    <EditOneOffDialog item={item} stores={stores} categories={categories}>
      <button
        type="button"
        aria-label={`Change ${item.name}`}
        className="flex w-11 shrink-0 items-center justify-center border-l text-muted-foreground transition-colors outline-none hover:bg-accent/50 hover:text-foreground focus-visible:bg-accent"
      >
        <Pencil className="size-4" aria-hidden />
      </button>
    </EditOneOffDialog>
  );
}

function EditOneOffDialog({
  item,
  stores,
  categories,
  children,
}: {
  item: Editable;
  stores: Option[];
  categories: Option[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useDialogOpen();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className={DIALOG_POSITION}
        // Usually opened to set the department, so do not bring up the keyboard for the name.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle>Change one-off item</DialogTitle>
          <DialogDescription>The department decides where it comes in the walk through the store.</DialogDescription>
        </DialogHeader>
        <EditForm item={item} stores={stores} categories={categories} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  item,
  stores,
  categories,
  onDone,
}: {
  item: Editable;
  stores: Option[];
  categories: Option[];
  onDone: () => void;
}) {
  const formId = useId();
  const [name, setName] = useState(item.name);
  const [storeId, setStoreId] = useState(item.storeId);
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  function run(action: () => ReturnType<typeof saveOneOffItem>, done: string) {
    setError(null);
    startBusy(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success(done);
        onDone();
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveOneOffItem({ id: item.id, name, storeId, categoryId }), "Changes saved.");
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`${formId}-name`}>What to buy</Label>
        <Input
          id={`${formId}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          maxLength={ONE_OFF_MAX_LENGTH}
          className="h-11"
        />
      </div>
      <OptionSelect
        id={`${formId}-store`}
        label="Store"
        noneLabel="Any store"
        options={stores}
        value={storeId}
        onChange={setStoreId}
      />
      <OptionSelect
        id={`${formId}-category`}
        label="Store department"
        noneLabel="Not set"
        options={categories}
        value={categoryId}
        onChange={setCategoryId}
      />
      <FormError message={error} />
      <div className="space-y-2">
        <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full text-destructive hover:text-destructive"
          disabled={busy}
          onClick={() => run(() => deleteOneOffItem(item.id), `${item.name} removed.`)}
        >
          Remove from the list
        </Button>
      </div>
    </form>
  );
}

function OptionSelect({
  id,
  label,
  noneLabel,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  noneLabel: string;
  options: Option[];
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value === null ? NONE : String(value)}
        onValueChange={(next) => onChange(next === NONE ? null : Number(next))}
      >
        <SelectTrigger id={id} className="w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem className="py-2.5" value={NONE}>
            {noneLabel}
          </SelectItem>
          {options.map((option) => (
            <SelectItem className="py-2.5" key={option.id} value={String(option.id)}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
      {message}
    </p>
  );
}
