"use client";

import { ItemPhoto } from "@/components/item-photo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** A small photo of the section in the page header; tap it to see where the section is. */
export function SectionPhoto({ name, photoUrl }: { name: string; photoUrl: string }) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label={`Show where ${name} is`}
        className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ItemPhoto src={photoUrl} alt="" className="size-10" sizes="80px" />
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>This is where to count.</DialogDescription>
        </DialogHeader>
        <ItemPhoto
          src={photoUrl}
          alt={`Photo of ${name}`}
          fit="contain"
          sizes="(max-width: 480px) 100vw, 420px"
          className="aspect-[4/3] size-auto w-full rounded-xl"
        />
      </DialogContent>
    </Dialog>
  );
}
