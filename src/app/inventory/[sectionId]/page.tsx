import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CountList } from "@/components/inventory/count-list";
import { SectionPhoto } from "@/components/inventory/section-photo";
import { ListSkeleton } from "@/components/list-skeleton";
import { PageHeader } from "@/components/page-header";
import { getInventorySection } from "@/db/queries";

export const metadata: Metadata = { title: "Take inventory" };

type Props = { params: Promise<{ sectionId: string }> };

export default function InventorySectionPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Take inventory" backHref="/inventory" backLabel="All sections" />
          <div className="p-4">
            <ListSkeleton rows={4} className="h-40" />
          </div>
        </>
      }
    >
      <Section params={params} />
    </Suspense>
  );
}

async function Section({ params }: Props) {
  const { sectionId } = await params;
  const data = await getInventorySection(sectionId);
  if (!data) notFound();

  return (
    <>
      <PageHeader title={data.section.name} backHref="/inventory" backLabel="All sections">
        {data.section.photoUrl ? <SectionPhoto name={data.section.name} photoUrl={data.section.photoUrl} /> : null}
      </PageHeader>
      <CountList
        section={data.section}
        nextSection={data.nextSection}
        items={data.items}
        notStocked={data.notStocked}
      />
    </>
  );
}
