import Image from "next/image";
import styles from "./Contact.module.css";

export function ContactIcon({ name }: { name: "message" | "user" | "whatsapp" | "email" | "edit" | "pin" | "clock" | "store" | "lightning" | "shirt" | "boxes" }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "message" && <><path d="M21 11.5a9 9 0 0 1-13.5 7.8L2 21l1.7-5.5A9 9 0 1 1 21 11.5Z" /><path d="M8 11h.1M12 11h.1M16 11h.1" /></>}
    {name === "user" && <><circle cx="12" cy="7" r="4" /><path d="M4 22v-4a8 8 0 0 1 16 0v4" /></>}
    {name === "whatsapp" && <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></>}
    {name === "email" && <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="m3 6 9 7 9-7" /></>}
    {name === "edit" && <path d="m15 3 6 6M4 20l5-1L22 6l-5-5L4 14l-1 7 6-2" />}
    {name === "pin" && <><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Z" /><circle cx="12" cy="9" r="2.5" /></>}
    {name === "clock" && <><circle cx="12" cy="12" r="10" /><path d="M12 5v7l5 3" /></>}
    {name === "store" && <><path d="m4 3-2 7h20l-2-7H4Zm-2 7a3 3 0 0 0 5 2 3 3 0 0 0 5 0 3 3 0 0 0 5 0 3 3 0 0 0 5-2M4 13v9h16v-9M9 22v-7h6v7M8 3l-1 7m9-7 1 7" /></>}
    {name === "lightning" && <path d="m14 1-12 13h8l-1 9L22 9h-9l1-8Z" />}
    {name === "shirt" && <path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z" />}
    {name === "boxes" && <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10L3 7m9 5 9-5m-9 5v10M7.5 4.5l9 5v4" />}
  </svg>;
}

export function ClothingRack() {
  return <div className={styles.clothingRack} aria-hidden="true"><svg viewBox="0 0 230 160" fill="none" strokeLinecap="round" strokeLinejoin="round"><defs><linearGradient id="contact-wood" gradientUnits="userSpaceOnUse" x1="23" y1="15" x2="207" y2="15"><stop stopColor="#edc4a9" /><stop offset=".5" stopColor="#ffd8b8" /><stop offset="1" stopColor="#d8ab8b" /></linearGradient></defs><path d="M23 15h184" stroke="url(#contact-wood)" strokeWidth="8" /><path d="M67 17c16 0 6 16 0 20L40 56h54L67 37m94-20c16 0 6 16 0 20l-27 19h54l-27-19" stroke="#ddb292" strokeWidth="3" /></svg><div className={styles.hangingDress}><Image src="/products/floating/vestido-mariposa.webp" alt="" fill sizes="140px" /></div><div className={styles.hangingHoodie}><Image src="/products/floating/polera-osito.webp" alt="" fill sizes="140px" /></div></div>;
}

export function BoutiqueArt() {
  return <svg className={styles.boutiqueArt} viewBox="0 0 250 250" fill="none" aria-hidden="true"><defs><linearGradient id="contact-shop" x2="1" y2="1"><stop stopColor="#fff1f7" /><stop offset="1" stopColor="#f4cbe4" /></linearGradient><linearGradient id="contact-canopy" y2="1" x2="0"><stop stopColor="#ffcee5" /><stop offset="1" stopColor="#f38bbb" /></linearGradient><linearGradient id="contact-glass" x2="1" y2="1"><stop stopColor="#eadbff" /><stop offset="1" stopColor="#c2a0e1" /></linearGradient><linearGradient id="contact-location" x2="1" y2="1"><stop stopColor="#ffa9cf" /><stop offset="1" stopColor="#e96aab" /></linearGradient></defs><ellipse cx="130" cy="231" rx="100" ry="9" fill="#dfb3da" opacity=".2" /><rect x="53" y="105" width="169" height="121" rx="7" fill="url(#contact-shop)" /><rect x="47" y="219" width="183" height="10" rx="4" fill="#edbed5" /><rect x="76" y="144" width="66" height="57" rx="4" fill="#deb6df" /><rect x="82" y="150" width="54" height="44" rx="3" fill="url(#contact-glass)" /><path d="M109 150v44m-27-22h54m-44 13 28-26" stroke="#fff6" strokeWidth="3" /><rect x="157" y="139" width="44" height="80" rx="5" fill="#d6a4d2" /><rect x="163" y="145" width="32" height="64" rx="3" fill="url(#contact-glass)" /><path d="m168 194 20-24" stroke="#fff7" strokeWidth="3" /><circle cx="188" cy="183" r="2.5" fill="#fff0f9" /><path d="m67 80-25 38h192l-24-38H67Z" fill="#fff0f7" /><path d="m67 80-25 38h33l17-38H67Zm49 0-7 38h32l-1-38h-24Zm49 0 8 38h31l-17-38h-22Z" fill="url(#contact-canopy)" /><path d="M42 118h33v7a16.5 16.5 0 0 1-33 0v-7Zm67 0h32v7a16 16 0 0 1-32 0v-7Zm64 0h31v7a15.5 15.5 0 0 1-31 0v-7Z" fill="#f393bc" /><path d="M75 118h34v7a17 17 0 0 1-34 0v-7Zm66 0h32v7a16 16 0 0 1-32 0v-7Zm63 0h30v7a15 15 0 0 1-30 0v-7Z" fill="#ffe1ed" /><path d="M143 88s-25-25-25-44a25 25 0 0 1 50 0c0 19-25 44-25 44Z" fill="url(#contact-location)" /><circle cx="143" cy="43" r="10" fill="#fff4fb" /><path d="M33 209v-37" stroke="#a0b47f" strokeWidth="3" /><ellipse cx="24" cy="179" rx="7" ry="15" transform="rotate(-30 24 179)" fill="#b7c299" /><ellipse cx="43" cy="173" rx="7" ry="15" transform="rotate(32 43 173)" fill="#a4b882" /><ellipse cx="23" cy="197" rx="7" ry="13" transform="rotate(-55 23 197)" fill="#c1cba5" /><path d="M19 209h28l-4 21H23l-4-21Z" fill="#ec99c0" /><path d="m214 52 5-12m7 20 11-4m-8 14h12" stroke="#e7a0cd" strokeWidth="4" strokeLinecap="round" /></svg>;
}
