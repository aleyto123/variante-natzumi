import BarcodeLabels from "@/components/admin/BarcodeLabels";

export default function LabelsPage({ searchParams }: { searchParams: { producto?: string } }) {
  const id = Number(searchParams.producto);
  return <BarcodeLabels initialProductId={Number.isSafeInteger(id) && id > 0 ? id : null} />;
}
