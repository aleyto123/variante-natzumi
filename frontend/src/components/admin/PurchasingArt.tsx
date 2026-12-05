import OwnerIcon from "./OwnerIcon";
import styles from "./Purchasing.module.css";

export function PurchasingIcon({ name }: { name: string }) {
  if (!["save", "phone", "notes", "store", "folder", "money", "ruler", "userAdd", "close"].includes(name)) return <OwnerIcon name={name} />;
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "save" && <path d="M3 2h15l3 3v17H3V2Zm4 0v7h10V2M7 22v-9h10v9M14 4v3" />}
    {name === "phone" && <path d="m3 2 5 1 2 5-3 2c2 4 3 5 7 7l2-3 5 2 1 5c-8 4-24-12-19-19Z" />}
    {name === "notes" && <><path d="M4 2h12l4 4v16H4V2Zm12 0v5h4M8 11h8m-8 4h8m-8 4h5" /></>}
    {name === "store" && <><path d="m4 3-2 7h20l-2-7H4ZM4 13v9h16v-9M9 22v-7h6v7M8 3l-1 7m9-7 1 7" /><path d="M2 10a3 3 0 0 0 5 2 3 3 0 0 0 5 0 3 3 0 0 0 5 0 3 3 0 0 0 5-2" /></>}
    {name === "folder" && <path d="M2 6V3h7l3 3h10v15H2V6Zm0 3h20" />}
    {name === "money" && <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14c0 4 18 4 18 0V5M3 10c0 4 18 4 18 0M3 15c0 4 18 4 18 0" /></>}
    {name === "ruler" && <path d="m2 17 15-15 5 5L7 22l-5-5Zm12-12 2 2m-5 1 2 2m-5 1 2 2m-5 1 2 2" />}
    {name === "userAdd" && <><circle cx="9" cy="6" r="4" /><path d="M15 14a8 8 0 0 0-13 5v3h11m6-11v10m-5-5h10" /></>}
    {name === "close" && <path d="m5 5 14 14M5 19 19 5" />}
  </svg>;
}

export default function PurchasingArt({ fabric = false, inline = false }: { fabric?: boolean; inline?: boolean }) {
  return <div
    className={inline ? styles.formArt : styles.headerArt}
    data-art={fabric ? "fabric" : "clipboard"}
    aria-hidden="true"
  ><span /></div>;
}
