import { notFound } from "next/navigation";
import { ElephantDetail } from "@/components/ElephantDetail";
import { ElephantList } from "@/components/ElephantList";
import { SplitLayout } from "@/components/SplitLayout";
import { ELEPHANT_ID } from "@/lib/herd/selection";

export default async function ElephantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!ELEPHANT_ID.test(id)) notFound();
  return (
    <SplitLayout
      phoneView="detail"
      selectedId={id}
      list={<ElephantList selectedId={id} />}
      detail={<ElephantDetail id={id} />}
    />
  );
}
