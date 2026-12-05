import Image from "next/image";
import OwnerIcon from "./OwnerIcon";
import styles from "./Production.module.css";

export function ProductionIcon({ name }: { name: string }) {
  if (!["calendar", "check", "eye", "gear", "grid", "needle", "shield"].includes(name)) return <OwnerIcon name={name} />;
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "calendar" && <><rect x="3" y="5" width="18" height="17" rx="2" /><path d="M7 2v6m10-6v6M3 11h18" /></>}
    {name === "check" && <><circle cx="12" cy="12" r="10" /><path d="m7 12 3 3 7-7" /></>}
    {name === "eye" && <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>}
    {name === "gear" && <><path d="m9 2-1 3-3-1-2 4 2 2v4l-2 2 2 4 3-1 1 3h6l1-3 3 1 2-4-2-2v-4l2-2-2-4-3 1-1-3H9Z" /><circle cx="12" cy="12" r="4" /></>}
    {name === "grid" && <path d="M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z" />}
    {name === "needle" && <><path d="M3 16h18v5H3v-5Zm3 0V5h11l4 6h-8V8H9v8m8-5v5M1 21h22" /><circle cx="6" cy="5" r="2" /></>}
    {name === "shield" && <path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 9 3 3 5-6" />}
  </svg>;
}

export default function ProductionArt() {
  return <div className={styles.headerArt} aria-hidden="true">
    <svg className={styles.rack} viewBox="0 0 300 165" fill="none"><defs><linearGradient id="production-wood" gradientUnits="userSpaceOnUse" x1="65" y1="15" x2="250" y2="150"><stop stopColor="#ffdfc1" /><stop offset=".5" stopColor="#eeb18e" /><stop offset="1" stopColor="#f2cbae" /></linearGradient></defs><path d="M65 158V31q0-17 17-17h148q17 0 17 17v127" stroke="url(#production-wood)" strokeWidth="8" strokeLinecap="round" /><path d="M111 16c10-14 20 5 7 11l-20 15h43l-23-15m65-11c10-14 20 5 7 11l-20 15h43l-23-15" stroke="#cc9b80" strokeWidth="2" strokeLinecap="round" /><path d="M274 130V35m0 66c-23-2-30-21-26-25 16-1 26 15 26 25Zm0-25c18-5 24-23 19-26-15 3-19 14-19 26Zm0-20c-18-9-21-25-15-27 13 6 15 16 15 27Zm0 65c21-4 28-18 24-22-15 0-24 12-24 22Z" stroke="#95a66e" fill="#b1c995" strokeWidth="2" /><path d="M257 126h36l-5 34h-26l-5-34Z" fill="#f1bdd5" /><path d="M17 150c23-12 15-27 2-20-17 12 26 33 46-11" stroke="#e9a2d2" strokeDasharray="4 4" /></svg>
    <div className={styles.hangingDress}><Image src="/products/floating/vestido-mariposa.webp" alt="" fill sizes="110px" unoptimized /></div>
    <div className={styles.hangingTop}><Image src="/products/floating/polo-good-vibes.webp" alt="" fill sizes="100px" unoptimized /></div>
    <span className={styles.folded} /><span className={styles.foldedTop} />
  </div>;
}
