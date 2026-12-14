import type { Metadata } from "next";
import { Suspense } from "react";
import { createSection, deleteSection, renameSection, reorderSections, setSectionPhoto } from "@/app/actions";
import { ListSkeleton } from "@/components/list-skeleton";
import { EditableList } from "@/components/manage/editable-list";
import { PageHeader } from "@/components/page-header";
import { getSections } from "@/db/queries";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Kitchen sections" };

export default function SectionsPage() {
  return (
    <>
      <PageHeader title="Kitchen sections" backHref="/manage" backLabel="Stock list" />
      <div className="space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          The places food is stored. Put them in the order you would walk the kitchen when taking inventory, and
          tap the camera to add a photo of each one so whoever is counting knows where it is.
        </p>
        <Suspense fallback={<ListSkeleton rows={4} className="h-14" />}>
          <Sections />
        </Suspense>
      </div>
    </>
  );
}

async function Sections() {
  const sections = await getSections();
  return (
    <EditableList
      noun="section"
      addPlaceholder="New section, e.g. Garage Freezer"
      entries={sections.map((s) => ({
        id: s.id,
        name: s.name,
        hint: plural(s.itemCount, "item"),
        photoUrl: s.photoUrl,
      }))}
      createAction={createSection}
      renameAction={renameSection}
      deleteAction={deleteSection}
      reorderAction={reorderSections}
      photoAction={setSectionPhoto}
      deleteNote="A section can only be deleted once it has no items in it."
    />
  );
}
