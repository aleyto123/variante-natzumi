import Storefront from "@/components/storefront/Storefront";
export const dynamic = "force-dynamic";
export default async function ProductPage({params}:{params:Promise<{id:string}>}){
  const { id } = await params;
  return <Storefront view="product" initialProductId={id}/>;
}
