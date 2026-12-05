import Workspace from "@/components/admin/Workspace";
export default function ModulePage({params}:{params:{module:string}}){return <Workspace module={params.module} />;}
