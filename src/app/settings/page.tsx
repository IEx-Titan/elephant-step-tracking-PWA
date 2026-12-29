import { ElephantDetail } from "@/components/ElephantDetail";
import { SelectionDefaults } from "@/components/SelectionDefaults";
import { SplitLayout } from "@/components/SplitLayout";
import { hasDatabase } from "@/lib/db";
import { parseSelectedId, SELECTION_PARAM } from "@/lib/herd/selection";
import { SettingsScreen } from "./SettingsScreen";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const selectedId = parseSelectedId((await searchParams)[SELECTION_PARAM]);
  return (
    <>
      <SelectionDefaults tab="settings" selectedId={selectedId} />
      <SplitLayout
        phoneView="list"
        selectedId={selectedId}
        list={<SettingsScreen sampleData={!hasDatabase()} />}
        detail={
          selectedId ? (
            <ElephantDetail id={selectedId} />
          ) : (
            <p className="mt-24 text-center text-[15px] text-muted">Changes apply right away</p>
          )
        }
      />
    </>
  );
}
