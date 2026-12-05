import BarcodeLabels from "@/components/admin/BarcodeLabels";

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  const id = Number((await searchParams).producto);
  return <BarcodeLabels initialProductId={Number.isSafeInteger(id) && id > 0 ? id : null} />;
}
