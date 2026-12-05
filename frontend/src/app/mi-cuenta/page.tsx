import Storefront from "@/components/storefront/Storefront";
export const metadata = { title: { absolute: "Mi cuenta | Natzumi & Mathias" }, robots: {index:false, follow:true} };
export default function Page() { return <Storefront view="account" />; }
