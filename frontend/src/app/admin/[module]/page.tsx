import { notFound } from "next/navigation";
import Profile from "@/components/admin/Profile";
import Users from "@/components/admin/Users";
import { Inventory, Orders } from "@/components/admin/ExpoOperations";

const screens = { usuarios: Users, perfil: Profile, existencias: Inventory, pedidos: Orders };
export default async function ModulePage({params}:{params:Promise<{module:string}>}){
  const { module } = await params;
  if (!Object.hasOwn(screens, module)) notFound();
  const Screen = screens[module as keyof typeof screens];
  return <Screen />;
}
