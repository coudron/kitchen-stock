"use client";

import { ArrowDown, ArrowUp, Camera, ChevronRight, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/app/actions";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { uploadPhoto } from "@/lib/upload-photo";

export type ListEntry = {
  id: number;
  name: string;
  /** Small grey text under the name, e.g. "3 items". */
  hint?: string;
  /** Optional link shown on the right of the row. */
  link?: { href: string; label: string };
  /** The row's photo, for lists that pass `photoAction`. */
  photoUrl?: string | null;
};

type Props = {
  entries: ListEntry[];
  /** Singular noun for messages: "section", "store"... */
  noun: string;
  reorderAction: (orderedIds: number[]) => Promise<ActionResult>;
  createAction?: (name: string) => Promise<ActionResult>;
  renameAction?: (id: number, name: string) => Promise<ActionResult>;
  deleteAction?: (id: number) => Promise<ActionResult>;
  /** Gives every row a photo that can be taken, retaken and removed. */
  photoAction?: (id: number, photoUrl: string | null) => Promise<ActionResult>;
  /** Explains what happens to related data when a row is deleted. */
  deleteNote?: string;
  addPlaceholder?: string;
};

const SAVE_ERROR = "Could not save. Check your connection and try again.";

/** A named, ordered list: add, rename, delete and move rows up or down. */
export function EditableList({
  entries,
  noun,
  reorderAction,
  createAction,
  renameAction,
  deleteAction,
  photoAction,
  deleteNote,
  addPlaceholder,
}: Props) {
  const [ordered, setOrder] = useOptimistic(entries, (state, ids: number[]) =>
    ids.map((id) => state.find((entry) => entry.id === id)).filter((entry) => entry !== undefined),
  );
  const [pending, startTransition] = useTransition();
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<ListEntry | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleting, setDeleting] = useState<ListEntry | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /** The row the open file picker is for. */
  const photoTarget = useRef<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const viewing = ordered.find((entry) => entry.id === viewingId) ?? null;

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onSuccess?.();
        else toast.error(result.error);
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  function pickPhoto(entry: ListEntry) {
    photoTarget.current = entry.id;
    fileRef.current?.click();
  }

  async function savePickedPhoto(file: File | undefined) {
    const target = photoTarget.current;
    if (!file || target === null || !photoAction) return;
    setUploadingId(target);
    try {
      const url = await uploadPhoto(file);
      const result = await photoAction(target, url);
      if (!result.ok) toast.error(result.error);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The photo could not be uploaded.");
    } finally {
      setUploadingId(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    const ids = ordered.map((entry) => entry.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    startTransition(async () => {
      setOrder(ids);
      try {
        const result = await reorderAction(ids);
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error(SAVE_ERROR);
      }
    });
  }

  return (
    <div className="space-y-3">
      {ordered.length > 0 ? (
        <ol className="divide-y overflow-hidden rounded-xl border bg-card">
          {ordered.map((entry, index) => (
            <li key={entry.id} className="flex items-center gap-1 py-1.5 pr-1.5 pl-1">
              <div className="flex shrink-0 flex-col">
                <button
                  type="button"
                  aria-label={`Move ${entry.name} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  className="flex h-7 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-25"
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${entry.name} down`}
                  disabled={index === ordered.length - 1}
                  onClick={() => move(index, 1)}
                  className="flex h-7 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-25"
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
              </div>
              <span className="w-5 shrink-0 text-center text-xs text-muted-foreground tabular-nums">{index + 1}</span>
              {photoAction ? (
                <button
                  type="button"
                  disabled={uploadingId !== null}
                  aria-label={entry.photoUrl ? `Photo of ${entry.name}` : `Add a photo of ${entry.name}`}
                  onClick={() => (entry.photoUrl ? setViewingId(entry.id) : pickPhoto(entry))}
                  className="relative ml-1 shrink-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {entry.photoUrl ? (
                    <ItemPhoto src={entry.photoUrl} alt="" className="size-12" sizes="96px" />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                      <Camera className="size-5" aria-hidden />
                    </span>
                  )}
                  {uploadingId === entry.id ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/70">
                      <Loader2 className="size-5 animate-spin" aria-label="Uploading" />
                    </span>
                  ) : null}
                </button>
              ) : null}
              <div className="min-w-0 flex-1 px-1">
                <p className="truncate font-medium">{entry.name}</p>
                {entry.hint ? <p className="truncate text-xs text-muted-foreground">{entry.hint}</p> : null}
              </div>
              {entry.link ? (
                <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                  <Link href={entry.link.href}>
                    {entry.link.label} <ChevronRight aria-hidden />
                  </Link>
                </Button>
              ) : null}
              {renameAction ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-10 text-muted-foreground"
                  aria-label={`Rename ${entry.name}`}
                  onClick={() => {
                    setRenameValue(entry.name);
                    setRenaming(entry);
                  }}
                >
                  <Pencil aria-hidden />
                </Button>
              ) : null}
              {deleteAction ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-10 text-muted-foreground hover:text-destructive"
                  aria-label={`Delete ${entry.name}`}
                  onClick={() => setDeleting(entry)}
                >
                  <Trash2 aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No {noun}s yet.
        </p>
      )}

      {createAction ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newName.trim()) return;
            run(() => createAction(newName), () => setNewName(""));
          }}
        >
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder={addPlaceholder ?? `New ${noun}`}
            aria-label={`New ${noun} name`}
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            className="h-11"
          />
          <Button type="submit" className="h-11" disabled={pending || !newName.trim()}>
            <Plus aria-hidden /> Add
          </Button>
        </form>
      ) : null}

      {photoAction ? (
        <>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => savePickedPhoto(event.target.files?.[0])}
          />
          <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewingId(null)}>
            <DialogContent className="max-w-md">
              {viewing ? (
                <>
                  <DialogHeader>
                    <DialogTitle>{viewing.name}</DialogTitle>
                  </DialogHeader>
                  <div className="relative">
                    <ItemPhoto
                      src={viewing.photoUrl ?? null}
                      alt={`Photo of ${viewing.name}`}
                      fit="contain"
                      sizes="(max-width: 480px) 100vw, 420px"
                      className="aspect-[4/3] size-auto w-full rounded-xl"
                    />
                    {uploadingId === viewing.id ? (
                      <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70">
                        <Loader2 className="size-6 animate-spin" aria-label="Uploading" />
                      </span>
                    ) : null}
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-muted-foreground"
                      disabled={pending || uploadingId !== null}
                      onClick={() => {
                        const target = viewing;
                        run(() => photoAction(target.id, null), () => setViewingId(null));
                      }}
                    >
                      Remove photo
                    </Button>
                    <Button type="button" disabled={pending || uploadingId !== null} onClick={() => pickPhoto(viewing)}>
                      <Camera aria-hidden /> {uploadingId === viewing.id ? "Uploading…" : "Retake photo"}
                    </Button>
                  </DialogFooter>
                </>
              ) : null}
            </DialogContent>
          </Dialog>
        </>
      ) : null}

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!renaming || !renameAction || !renameValue.trim()) return;
              const target = renaming;
              run(() => renameAction(target.id, renameValue), () => setRenaming(null));
            }}
          >
            <DialogHeader>
              <DialogTitle>Rename {noun}</DialogTitle>
            </DialogHeader>
            <Input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              aria-label={`${noun} name`}
              autoComplete="off"
              autoCapitalize="words"
              maxLength={80}
              className="h-11"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !renameValue.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>{deleteNote ?? "This cannot be undone."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deleting || !deleteAction) return;
                const target = deleting;
                run(() => deleteAction(target.id));
              }}
            >
              Delete {noun}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
