"use client";

import { Camera, Check, ExternalLink, ImageIcon, Loader2, Minus, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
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
import type { CatalogMatch } from "@/db/queries";
import { itemDetail, plural } from "@/lib/format";
import type { LookupOption, LookupResult } from "@/lib/product-lookup";
import { joinNames, siteForStoreName } from "@/lib/store-sites";
import { uploadPhoto } from "@/lib/upload-photo";

type Option = { id: number; name: string };
type StoreLink = { storeId: number; url: string };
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
  storeLinks: StoreLink[];
};
/** The products an AI lookup found, and which one (if any) is filled into the form. */
type Lookup = {
  options: LookupOption[];
  /** What the form held when the lookup ran, so picking a product can be undone. */
  before: {
    name: string;
    brand: string;
    size: string;
    photoUrl: string | null;
    categoryId: number | null;
    storeLinks: StoreLink[];
  };
  picked: number | null;
  listOpen: boolean;
};
/** Where the picked product's photo stands: being copied into our storage, or not to be had. */
type LookupPhoto = "idle" | "loading" | "missing";
/** A product picked from the store's product list under the name: what it replaced, and what to say about it. */
type CatalogPick = {
  before: { name: string; brand: string; size: string; storeLinks: StoreLink[] };
  headline: string;
  details: string[];
};
type CatalogResponse = { ok: true; products: CatalogMatch[] } | { ok: false; error: string };
type LookupResponse = { ok: true; data: LookupResult } | { ok: false; error: string };
type PhotoResponse = { ok: true; photoUrl: string | null } | { ok: false; error: string };
type Props = {
  item: FormItem | null;
  defaultSectionId: number | null;
  sections: Option[];
  stores: Option[];
  categories: Option[];
  /**
   * Given when the form is shown in a dialog on top of the stock list. Called
   * once the item is saved or deleted, in place of going to the stock list page.
   */
  onDone?: () => void;
};

const NONE = "none";

/**
 * The item form on a page of its own. Starts from a clean form on every fresh
 * visit, but keeps a draft across browser back/forward.
 */
export function ItemForm(props: Props) {
  const { bfcacheId } = useRouter();
  return <ItemFormFields key={bfcacheId} {...props} />;
}

/** The form itself. Whoever renders it directly decides when it starts afresh, with a `key`. */
export function ItemFormFields({ item, defaultSectionId, sections, stores, categories, onDone }: Props) {
  const router = useRouter();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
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
  const [storeLinks, setStoreLinks] = useState<StoreLink[]>(item?.storeLinks ?? []);

  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupPhoto, setLookupPhoto] = useState<LookupPhoto>("idle");
  // The name as it is being typed, while store products are wanted under it. Null once one is picked or focus moves on.
  const [suggestFor, setSuggestFor] = useState<string | null>(null);
  const [matches, setMatches] = useState<CatalogMatch[]>([]);
  const [catalogPick, setCatalogPick] = useState<CatalogPick | null>(null);
  const lookupAbort = useRef<AbortController | null>(null);
  const photoAbort = useRef<AbortController | null>(null);
  /** Photos already copied into our storage, by option, so picking one twice does not copy it twice. */
  const savedPhotos = useRef(new Map<LookupOption, string | null>());
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const busy = saving || deleting || uploading || lookingUp || lookupPhoto === "loading";
  const pickedOption = lookup && lookup.picked !== null ? lookup.options[lookup.picked] : null;

  const otherStores = stores.filter((store) => store.id !== storeId);
  // The store websites we know, going by the stores on the stock list. The first store wins if two share a site.
  const knownSites = new Map<string, { label: string; store: Option }>();
  for (const store of stores) {
    const site = siteForStoreName(store.name);
    if (site && !knownSites.has(site.key)) knownSites.set(site.key, { label: site.label, store });
  }
  const lookupSites = joinNames([...knownSites.values()].map((known) => known.label));
  const siteKeys = [...knownSites.keys()].join(",");
  const suggestText = suggestFor?.trim() ?? "";
  const suggestions = suggestText.length >= 2 ? matches : [];

  useEffect(
    () => () => {
      lookupAbort.current?.abort();
      photoAbort.current?.abort();
    },
    [],
  );

  function clearLookup() {
    photoAbort.current?.abort();
    photoAbort.current = null;
    savedPhotos.current.clear();
    setLookupPhoto("idle");
    setLookup(null);
  }

  // Store products matching the name, fetched a moment after the typing pauses.
  useEffect(() => {
    if (suggestText.length < 2 || !siteKeys) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalog?${new URLSearchParams({ q: suggestText, sites: siteKeys })}`, {
          signal: controller.signal,
        });
        const result = (await response.json()) as CatalogResponse;
        if (result.ok) setMatches(result.products);
      } catch {
        // Suggestions are a shortcut. Without them the form works as before, so stay quiet.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [suggestText, siteKeys]);

  function pickProduct(match: CatalogMatch) {
    const known = knownSites.get(match.site);
    if (!known) return;
    const { url } = match;
    const before = { name, brand, size, storeLinks };
    clearLookup();
    setName(match.title.slice(0, 80));
    if (match.brand) setBrand(match.brand);
    if (match.size) setSize(match.size);
    if (url) {
      setStoreLinks((links) => [
        ...links.filter((link) => link.storeId !== known.store.id),
        { storeId: known.store.id, url },
      ]);
    }
    const missing = joinNames([...(match.brand ? [] : ["brand"]), ...(match.size ? [] : ["size"]), "photo"]);
    setCatalogPick({
      before,
      headline: `Picked from the ${known.label} product list. Check it, then save.`,
      details: [
        ...(url
          ? []
          : [`${known.label} lists ${match.count} products with this name, most likely different sizes, so no product page was linked.`]),
        `Look up with AI can add the ${missing}.`,
      ],
    });
    setSuggestFor(null);
    setMatches([]);
    // After a tap the name field still has focus: leaving it puts a phone's keyboard away so the
    // form is visible. After a keyboard pick the focused row is about to disappear, so go back to the name.
    if (document.activeElement === nameRef.current) nameRef.current?.blur();
    else nameRef.current?.focus();
  }

  /** Puts back what the form held before a product was picked from the store's list. */
  function undoCatalogPick() {
    if (!catalogPick) return;
    const { before } = catalogPick;
    setName(before.name);
    setBrand(before.brand);
    setSize(before.size);
    setStoreLinks(before.storeLinks);
    setCatalogPick(null);
  }

  async function lookUp() {
    if (name.trim().length < 2) {
      setError("Type what the item is first, then look it up.");
      nameRef.current?.focus();
      return;
    }
    const controller = new AbortController();
    lookupAbort.current = controller;
    setError(null);
    clearLookup();
    setCatalogPick(null);
    setLookingUp(true);
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, brand, size, storeId }),
        signal: controller.signal,
      });
      const result = (await response.json().catch(() => null)) as LookupResponse | null;
      if (!result?.ok) throw new Error(result?.error ?? "The lookup failed. Please try again.");

      const found: Lookup = {
        options: result.data.options,
        before: { name, brand, size, photoUrl, categoryId, storeLinks },
        picked: null,
        listOpen: true,
      };
      // With only one match there is nothing to choose between.
      if (found.options.length === 1) pickOption(found, 0);
      else setLookup(found);
    } catch (err) {
      if (controller.signal.aborted) return;
      // fetch() itself rejects with a TypeError when the network is down.
      const offline = !(err instanceof Error) || err instanceof TypeError;
      toast.error(offline ? "The lookup failed. Check your connection and try again." : err.message);
    } finally {
      if (lookupAbort.current === controller) {
        lookupAbort.current = null;
        setLookingUp(false);
      }
    }
  }

  function cancelLookup() {
    lookupAbort.current?.abort();
    lookupAbort.current = null;
    setLookingUp(false);
  }

  /** Fills the form from one of the products found. Always starts from what was there before the lookup. */
  function pickOption(found: Lookup, index: number) {
    const option = found.options[index];
    const { before } = found;
    setName(option.name || before.name);
    setBrand(option.brand || before.brand);
    setSize(option.size || before.size);
    // A department someone already chose is theirs to keep.
    setCategoryId(before.categoryId ?? option.categoryId);
    setStoreLinks(option.links.map((link) => ({ storeId: link.storeId, url: link.url })));
    setPhotoUrl(before.photoUrl);
    setLookup({ ...found, picked: index, listOpen: false });
    void fetchOptionPhoto(option);
  }

  /** Has the picked product's photo copied into our photo storage, then shows it. */
  async function fetchOptionPhoto(option: LookupOption) {
    photoAbort.current?.abort();
    photoAbort.current = null;
    const saved = savedPhotos.current.get(option);
    if (saved !== undefined) {
      if (saved) setPhotoUrl(saved);
      setLookupPhoto(saved ? "idle" : "missing");
      return;
    }

    const controller = new AbortController();
    photoAbort.current = controller;
    setLookupPhoto("loading");
    let found: string | null = null;
    try {
      const response = await fetch("/api/lookup/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: option.imageUrl, pageUrls: option.links.map((link) => link.url) }),
        signal: controller.signal,
      });
      const result = (await response.json().catch(() => null)) as PhotoResponse | null;
      if (result?.ok) {
        found = result.photoUrl;
        savedPhotos.current.set(option, found);
      }
    } catch {
      // Without a photo the form is still filled in. The person adds their own.
    }
    if (photoAbort.current !== controller) return;
    photoAbort.current = null;
    if (found) setPhotoUrl(found);
    setLookupPhoto(found ? "idle" : "missing");
  }

  /** Puts back what the form held before the lookup, and offers the list again. */
  function undoLookup() {
    if (!lookup) return;
    const { before } = lookup;
    photoAbort.current?.abort();
    photoAbort.current = null;
    setLookupPhoto("idle");
    setName(before.name);
    setBrand(before.brand);
    setSize(before.size);
    setPhotoUrl(before.photoUrl);
    setCategoryId(before.categoryId);
    setStoreLinks(before.storeLinks);
    if (lookup.options.length > 1) setLookup({ ...lookup, picked: null, listOpen: true });
    else clearLookup();
  }

  /** Closes the list of options. If none was picked, the lookup is over. */
  function closeOptions() {
    if (!lookup) return;
    if (lookup.picked === null) clearLookup();
    else setLookup({ ...lookup, listOpen: false });
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    // Their own photo wins over one still on its way from a lookup.
    photoAbort.current?.abort();
    photoAbort.current = null;
    setLookupPhoto("idle");
    setUploading(true);
    setError(null);
    try {
      setPhotoUrl(await uploadPhoto(file));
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
          storeLinks,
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
          setStoreLinks([]);
          clearLookup();
          setCatalogPick(null);
          nameRef.current?.focus();
          // Back to the top of the form: of the dialog when in one, of the page otherwise.
          const dialog = formRef.current?.closest("[data-item-dialog-scroll]");
          if (dialog) dialog.scrollTo({ top: 0 });
          else window.scrollTo({ top: 0 });
        } else {
          toast.success(item ? "Changes saved." : `${name.trim()} added.`);
          if (onDone) onDone();
          else router.push("/manage");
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
        // On its own page, the action redirects back to the stock list on success.
        const result = await deleteItem(item.id, { stay: onDone !== undefined });
        if (result && !result.ok) toast.error(result.error);
        else if (onDone) {
          toast.success(`${item.name} deleted.`);
          onDone();
        }
      } catch {
        toast.error("Could not delete the item. Check your connection and try again.");
      }
    });
  }

  return (
    <form
      ref={formRef}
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
          {uploading || lookupPhoto === "loading" ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70">
              <Loader2 className="size-6 animate-spin" aria-label={uploading ? "Uploading" : "Getting the product photo"} />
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
        <div
          className="space-y-2"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSuggestFor(null);
          }}
        >
          <Field label="Item name" htmlFor={`${formId}-name`}>
            <Input
              id={`${formId}-name`}
              ref={nameRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setSuggestFor(event.target.value);
              }}
              placeholder="Soy sauce"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={80}
              className="h-11"
            />
          </Field>
          {suggestions.length > 0 ? (
            <ul aria-label="Matching store products" className="divide-y overflow-hidden rounded-lg border">
              {suggestions.map((match) => {
                const detail = [match.brand, match.size, match.count > 1 ? `${match.count} with this name` : ""]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={`${match.site}|${match.title}|${match.brand}|${match.size}`}>
                    <button
                      type="button"
                      // Keeps focus in the name field, so the list is still there when the tap lands.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickProduct(match)}
                      className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm outline-none hover:bg-accent/50 focus-visible:bg-accent"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{match.title}</span>
                        {detail ? <span className="block text-xs text-muted-foreground">{detail}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{knownSites.get(match.site)?.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {lookupSites ? (
          <div className="space-y-2">
            {lookingUp ? (
              <div className="flex items-center gap-2">
                <p role="status" className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md border px-3 text-sm font-medium">
                  <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                  <span className="truncate">Searching {lookupSites}…</span>
                </p>
                <Button type="button" variant="ghost" className="h-11" onClick={cancelLookup}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" className="h-11 w-full" disabled={busy} onClick={lookUp}>
                <Sparkles aria-hidden /> Look up with AI
              </Button>
            )}
            {lookup?.listOpen ? (
              <div className="overflow-hidden rounded-lg border">
                <div className="flex items-center gap-2 bg-muted py-1 pr-1.5 pl-3">
                  <p id={`${formId}-options`} role="status" className="min-w-0 flex-1 text-sm font-medium">
                    Found {plural(lookup.options.length, "match", "matches")}. Tap the one you mean.
                  </p>
                  <Button type="button" variant="ghost" size="sm" className="h-9 shrink-0" onClick={closeOptions}>
                    {lookup.picked === null ? "None of these" : "Close"}
                  </Button>
                </div>
                <ul aria-labelledby={`${formId}-options`} className="divide-y border-t">
                  {lookup.options.map((option, index) => {
                    const detail = itemDetail(option.brand, option.size);
                    return (
                      <li key={option.links.map((link) => link.url).join(" ")}>
                        <button
                          type="button"
                          aria-pressed={lookup.picked === index}
                          onClick={() => pickOption(lookup, index)}
                          className="flex min-h-16 w-full items-center gap-3 p-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent active:bg-accent"
                        >
                          <OptionPhoto src={option.thumbUrl} />
                          <span className="min-w-0 flex-1">
                            <span className="block leading-snug font-semibold">{option.name}</span>
                            {detail ? <span className="block text-sm text-muted-foreground">{detail}</span> : null}
                            <span className="block text-xs text-muted-foreground">
                              {joinNames(option.links.map((link) => link.storeName))}
                            </span>
                            {option.note ? <span className="block text-xs text-muted-foreground">{option.note}</span> : null}
                          </span>
                          {lookup.picked === index ? <Check className="size-5 shrink-0" aria-hidden /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : lookup && pickedOption ? (
              <div className="space-y-1">
                <div role="status" className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium">
                      Filled in from {joinNames(pickedOption.links.map((link) => link.storeName))}. Check it, then save.
                    </p>
                    {pickedOption.note ? <p className="text-muted-foreground">{pickedOption.note}</p> : null}
                    {lookupPhoto === "loading" ? <p className="text-muted-foreground">Getting the product photo…</p> : null}
                    {lookupPhoto === "missing" ? (
                      <p className="text-muted-foreground">No product photo could be fetched, so add your own.</p>
                    ) : null}
                  </div>
                  <Button type="button" variant="ghost" size="sm" className="-mr-1.5 shrink-0" onClick={undoLookup}>
                    Undo
                  </Button>
                </div>
                {lookup.options.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 text-muted-foreground"
                    onClick={() => setLookup({ ...lookup, listOpen: true })}
                  >
                    Not the right one? See all {lookup.options.length} matches
                  </Button>
                ) : null}
              </div>
            ) : catalogPick ? (
              <div role="status" className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{catalogPick.headline}</p>
                  {catalogPick.details.map((detail) => (
                    <p key={detail} className="text-muted-foreground">
                      {detail}
                    </p>
                  ))}
                </div>
                <Button type="button" variant="ghost" size="sm" className="-mr-1.5 shrink-0" onClick={undoCatalogPick}>
                  Undo
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {lookingUp
                  ? "This takes about 30 seconds."
                  : name.trim()
                    ? `Finds the matches on ${lookupSites} for you to pick from, then fills in the brand, size, photo and store links.`
                    : `Type something like “Kikkoman soy sauce”, then tap to pick the match from ${lookupSites} and fill in the brand, size, photo and store links.`}
              </p>
            )}
          </div>
        ) : null}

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
              disabled={parQty <= 0}
              onClick={() => setParQty((qty) => Math.max(0, qty - 1))}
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
              {parQty === 0
                ? "Not stocked right now. It stays on this list but is left out of inventory and shopping."
                : `Anything below ${parQty} at inventory goes on the shopping list.`}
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

        {storeLinks.length > 0 ? (
          <div className="space-y-2">
            <p id={`${formId}-links`} className="text-sm font-medium">
              Product pages
            </p>
            <ul aria-labelledby={`${formId}-links`} className="divide-y overflow-hidden rounded-lg border">
              {storeLinks.map((link) => {
                const storeName = stores.find((store) => store.id === link.storeId)?.name ?? "Store";
                return (
                  <li key={link.storeId} className="flex items-center">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-11 min-w-0 flex-1 items-center gap-2 px-3 text-sm outline-none hover:bg-accent/50 focus-visible:bg-accent"
                    >
                      <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="shrink-0 font-medium">{storeName}</span>
                      <span className="truncate text-muted-foreground">{linkLabel(link.url)}</span>
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0 text-muted-foreground"
                      aria-label={`Remove the ${storeName} link`}
                      onClick={() => setStoreLinks((links) => links.filter((other) => other.storeId !== link.storeId))}
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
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

/** "publix.com/pd/kikkoman-soy-sauce/…", enough to recognise the page at a glance. */
function linkLabel(url: string) {
  try {
    const { hostname, pathname } = new URL(url);
    return `${hostname.replace(/^www\./, "")}${pathname}`;
  } catch {
    return url;
  }
}

/** A product photo in the list of lookup matches, straight from the store's image server. */
function OptionPhoto({ src }: { src: string | null }) {
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white text-muted-foreground/60">
      {src ? (
        // Not next/image: these are short-lived thumbnails on the stores' own image hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
      ) : (
        <ImageIcon className="size-1/3" aria-hidden />
      )}
    </span>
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
