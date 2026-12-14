import type { Metadata } from "next";
import { Suspense } from "react";
import {
  createCategory,
  createStore,
  deleteCategory,
  deleteStore,
  renameCategory,
  renameStore,
  reorderCategories,
  reorderStores,
} from "@/app/actions";
import { ListSkeleton } from "@/components/list-skeleton";
import { EditableList } from "@/components/manage/editable-list";
import { PageHeader } from "@/components/page-header";
import { getCategories, getStores } from "@/db/queries";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Stores and aisles" };

export default function StoresPage() {
  return (
    <>
      <PageHeader title="Stores and aisles" backHref="/manage" backLabel="Stock list" />
      <div className="space-y-8 p-4">
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Grocery stores</h2>
            <p className="text-sm text-muted-foreground">
              Open “Aisle order” to set the order you walk through each store.
            </p>
          </div>
          <Suspense fallback={<ListSkeleton rows={2} className="h-14" />}>
            <Stores />
          </Suspense>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Store departments</h2>
            <p className="text-sm text-muted-foreground">
              Shopping lists are grouped by these. This is the default order for a store that has none of its own.
            </p>
          </div>
          <Suspense fallback={<ListSkeleton rows={6} className="h-14" />}>
            <Departments />
          </Suspense>
        </section>
      </div>
    </>
  );
}

async function Stores() {
  const stores = await getStores();
  return (
    <EditableList
      noun="store"
      addPlaceholder="New store, e.g. Costco"
      entries={stores.map((s) => ({
        id: s.id,
        name: s.name,
        hint: `Usual store for ${plural(s.itemCount, "item")}`,
        link: { href: `/manage/stores/${s.id}`, label: "Aisle order" },
      }))}
      createAction={createStore}
      renameAction={renameStore}
      deleteAction={deleteStore}
      reorderAction={reorderStores}
      deleteNote="Items that are usually bought here stay on the stock list, but will have no usual store until you pick a new one."
    />
  );
}

async function Departments() {
  const categories = await getCategories();
  return (
    <EditableList
      noun="department"
      addPlaceholder="New department, e.g. Baby"
      entries={categories.map((c) => ({ id: c.id, name: c.name, hint: plural(c.itemCount, "item") }))}
      createAction={createCategory}
      renameAction={renameCategory}
      deleteAction={deleteCategory}
      reorderAction={reorderCategories}
      deleteNote="Items in this department stay on the stock list and show under “Other” when shopping."
    />
  );
}
