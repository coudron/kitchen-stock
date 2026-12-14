"use client";

import { Camera, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteItem, saveItem } from "@/app/actions";
import { ItemPhoto } from "@/components/item-photo";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { compressImage } from "@/lib/compress-image";

type Option = { id: number; name: string };
type FormItem = {
  id: number;
  name: string;
  brand: string;
  size: string;
  notes: string;
  photoUrl: string | null;
  sectionId: number;
  categoryId: number | null;
  storeId: number | null;
  parQty: number;
  altStoreIds: number[];
};
type Props = {
  item: FormItem | null;
  defaultSectionId: number | null;
  sections: Option[];
  stores: Option[];
  categories: Option[];
};

const NONE = "none";

/** Starts from a clean form on every fresh visit, but keeps a draft across browser back/forward. */
export function ItemForm(props: Props) {
  const { bfcacheId } = useRouter();
  return <ItemFormFields key={bfcacheId} {...props} />;
}

function ItemFormFields({ item, defaultSectionId, sections, stores, categories }: Props) {
  const router = useRouter();
  const formId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(item?.name ?? "");
  const [brand, setBrand] = useState(item?.brand ?? "");
  const [size, setSize] = useState(item?.size ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [photoUrl, setPhotoUrl] = useState(item?.photoUrl ?? null);
  const [sectionId, setSectionId] = useState<number | null>(
    item?.sectionId ?? defaultSectionId ?? (sections.length === 1 ? sections[0].id : null),
  );
  const [categoryId, setCategoryId] = useState<number | null>(item?.categoryId ?? null);
  const [storeId, setStoreId] = useState<number | null>(item?.storeId ?? null);
  const [altStoreIds, setAltStoreIds] = useState<number[]>(item?.altStoreIds ?? []);
  const [parQty, setParQty] = useState(item?.parQty ?? 1);

  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const busy = saving || deleting || uploading;

  const otherStores = stores.filter((store) => store.id !== storeId);

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", await compressImage(file));
      const response = await fetch("/api/upload", { method: "POST", body });
      const result = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !result?.url) throw new Error(result?.error ?? "The photo could not be uploaded.");
      setPhotoUrl(result.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The photo could not be uploaded.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit(addAnother: boolean) {
    if (!name.trim()) {
      setError("Give the item a name.");
      nameRef.current?.focus();
      return;
    }
    if (sectionId === null) {
      setError("Choose which kitchen section this item is kept in.");
      return;
    }
    setError(null);

    startSaving(async () => {
      try {
        const result = await saveItem({
          id: item?.id,
          name,
          brand,
          size,
          notes,
          photoUrl,
          sectionId,
          categoryId,
          storeId,
          altStoreIds,
          parQty,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (addAnother) {
          toast.success(`${name.trim()} added. Ready for the next one.`);
          // Keep section, store and department: neighbours on a shelf usually share them.
          setName("");
          setBrand("");
          setSize("");
          setNotes("");
          setPhotoUrl(null);
          setParQty(1);
          nameRef.current?.focus();
          window.scrollTo({ top: 0 });
        } else {
          toast.success(item ? "Changes saved." : `${name.trim()} added.`);
          router.push("/manage");
        }
      } catch {
        setError("Could not save. Check your connection and try again.");
      }
    });
  }

  function remove() {
    if (!item) return;
    startDeleting(async () => {
      try {
        // On success the action redirects back to the stock list.
        const result = await deleteItem(item.id);
        if (result && !result.ok) toast.error(result.error);
      } catch {
        toast.error("Could not delete the item. Check your connection and try again.");
      }
    });
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      {/* Photo */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          aria-label={photoUrl ? "Change photo" : "Add a photo"}
          className="relative shrink-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <ItemPhoto src={photoUrl} alt={name || "Item photo"} className="size-28 rounded-xl border" sizes="224px" />
          {uploading ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70">
              <Loader2 className="size-6 animate-spin" aria-label="Uploading" />
            </span>
          ) : null}
        </button>
        <div className="space-y-2">
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
            <Camera aria-hidden /> {uploading ? "Uploading…" : photoUrl ? "Change photo" : "Add photo"}
          </Button>
          {photoUrl && !uploading ? (
            <Button type="button" variant="ghost" size="sm" className="block text-muted-foreground" onClick={() => setPhotoUrl(null)}>
              Remove photo
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">A clear photo of the label helps whoever is counting or shopping.</p>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => choosePhoto(event.target.files?.[0])}
        />
      </div>

      {/* What it is */}
      <div className="space-y-4">
        <Field label="Item name" htmlFor={`${formId}-name`}>
          <Input
            id={`${formId}-name`}
            ref={nameRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Soy sauce"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={80}
            className="h-11"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand" htmlFor={`${formId}-brand`}>
            <Input
              id={`${formId}-brand`}
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
              placeholder="Kikkoman"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={80}
              className="h-11"
            />
          </Field>
          <Field label="Size" htmlFor={`${formId}-size`}>
            <Input
              id={`${formId}-size`}
              value={size}
              onChange={(event) => setSize(event.target.value)}
              placeholder="15 oz"
              autoComplete="off"
              maxLength={80}
              className="h-11"
            />
          </Field>
        </div>
      </div>

      {/* Where it lives and how many */}
      <div className="space-y-4">
        <Field label="Kitchen section" htmlFor={`${formId}-section`}>
          <Select value={sectionId === null ? "" : String(sectionId)} onValueChange={(value) => setSectionId(Number(value))}>
            <SelectTrigger id={`${formId}-section`} className="w-full data-[size=default]:h-11">
              <SelectValue placeholder="Where is it kept?" />
            </SelectTrigger>
            <SelectContent>
              {sections.map((section) => (
                <SelectItem className="py-2.5" key={section.id} value={String(section.id)}>
                  {section.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="space-y-2">
          <Label id={`${formId}-par`}>How many do we keep in stock?</Label>
          <div role="group" aria-labelledby={`${formId}-par`} className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="One fewer"
              disabled={parQty <= 1}
              onClick={() => setParQty((qty) => Math.max(1, qty - 1))}
            >
              <Minus aria-hidden />
            </Button>
            <output aria-live="polite" className="w-10 text-center text-2xl font-semibold tabular-nums">
              {parQty}
            </output>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="One more"
              disabled={parQty >= 99}
              onClick={() => setParQty((qty) => Math.min(99, qty + 1))}
            >
              <Plus aria-hidden />
            </Button>
            <p className="text-xs text-muted-foreground">
              Anything below {parQty} at inventory goes on the shopping list.
            </p>
          </div>
        </div>
      </div>

      {/* Where we buy it */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Usual store" htmlFor={`${formId}-store`}>
            <Select
              value={storeId === null ? NONE : String(storeId)}
              onValueChange={(value) => {
                const next = value === NONE ? null : Number(value);
                setStoreId(next);
                setAltStoreIds((ids) => ids.filter((id) => id !== next));
              }}
            >
              <SelectTrigger id={`${formId}-store`} className="w-full data-[size=default]:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem className="py-2.5" value={NONE}>Any store</SelectItem>
                {stores.map((store) => (
                  <SelectItem className="py-2.5" key={store.id} value={String(store.id)}>
                    {store.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Store department" htmlFor={`${formId}-category`}>
            <Select
              value={categoryId === null ? NONE : String(categoryId)}
              onValueChange={(value) => setCategoryId(value === NONE ? null : Number(value))}
            >
              <SelectTrigger id={`${formId}-category`} className="w-full data-[size=default]:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem className="py-2.5" value={NONE}>Not set</SelectItem>
                {categories.map((category) => (
                  <SelectItem className="py-2.5" key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        {storeId !== null && otherStores.length > 0 ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Also fine to buy at</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {otherStores.map((store) => {
                const checkboxId = `${formId}-alt-${store.id}`;
                return (
                  <div key={store.id} className="flex h-9 items-center gap-2">
                    <Checkbox
                      id={checkboxId}
                      className="size-5"
                      checked={altStoreIds.includes(store.id)}
                      onCheckedChange={(checked) =>
                        setAltStoreIds((ids) =>
                          checked === true ? [...ids, store.id] : ids.filter((id) => id !== store.id),
                        )
                      }
                    />
                    <Label htmlFor={checkboxId} className="font-normal">
                      {store.name}
                    </Label>
                  </div>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <Field label="Notes (optional)" htmlFor={`${formId}-notes`}>
          <Textarea
            id={`${formId}-notes`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Low sodium only. Unsalted if they are out."
            maxLength={500}
            rows={2}
          />
        </Field>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy}>
          {saving ? "Saving…" : item ? "Save changes" : "Save item"}
        </Button>
        {item ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" className="w-full text-destructive hover:text-destructive" disabled={busy}>
                <Trash2 aria-hidden /> {deleting ? "Deleting…" : "Delete item"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {item.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  It will be removed from the stock list, inventory counts and shopping lists. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep item</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={remove}>
                  Delete item
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Button type="button" variant="outline" size="lg" className="h-12 w-full" disabled={busy} onClick={() => submit(true)}>
            Save and add another
          </Button>
        )}
      </div>
    </form>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
