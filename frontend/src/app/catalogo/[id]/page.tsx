import Storefront from "@/components/storefront/Storefront";
export const dynamic = "force-dynamic";
export default function ProductPage({params}:{params:{id:string}}){
  return <Storefront view="product" initialProductId={params.id}/>;
}
