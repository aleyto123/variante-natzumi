import Image from "next/image";
import Link from "next/link";
import styles from "./StoreFooter.module.css";

function FooterIcon({ name }: { name: "heart" | "tag" | "pin" | "phone" | "clock" | "whatsapp" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "heart" && <path fill="currentColor" stroke="none" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />}
    {name === "tag" && <><path fill="currentColor" stroke="none" d="m2 12 10-10h10v10L12 22 2 12Z" /><circle cx="17" cy="7" r="1.2" fill="white" stroke="none" /></>}
    {name === "pin" && <><path fill="currentColor" stroke="none" d="M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8Z" /><circle cx="12" cy="9" r="2.8" fill="white" stroke="none" /></>}
    {name === "phone" && <path d="M5 2 2 5c0 8 9 17 17 17l3-3-6-4-2 3c-3-1-7-5-8-8l3-2-4-6Z" />}
    {name === "clock" && <><circle cx="12" cy="12" r="10" /><path d="M12 6v6h5" /></>}
    {name === "whatsapp" && <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></>}
  </svg>;
}

export default function StoreFooter({ contact }: { contact: string }) {
  return <footer className={styles.footer}>
    <svg className={styles.wave} viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 28C190-20 305 65 510 40S790 75 1000 40 1260-8 1440 25V80H0Z" fill="currentColor" /></svg>
    <svg className={styles.bear} viewBox="0 0 120 110" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><circle cx="24" cy="25" r="16" /><circle cx="96" cy="25" r="16" /><circle cx="24" cy="25" r="8" /><circle cx="96" cy="25" r="8" /><ellipse cx="60" cy="62" rx="47" ry="38" fill="#f4e4fc" /><circle cx="45" cy="57" r="3" fill="currentColor" /><circle cx="76" cy="57" r="3" fill="currentColor" /><path d="m55 66 5 5 5-5h-10Zm5 5v7m0 0c-4 5-10 1-10-2m10 2c4 5 10 1 10-2" /><path d="M32 68h7m43 0h7" stroke="#df96d3" strokeWidth="5" /></svg>
    <svg className={styles.plane} viewBox="0 0 210 100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 76c25 26 75 15 64-12-12-28-47 6-21 23 26 17 60 7 81-26" strokeDasharray="5 6" /><path d="m119 32 77-22-36 50-15-17-20 6 5-16 66-23-51 33m-15-10 15 10m0 0 1 17 14-16" /></svg>
    <div className={styles.container}>
      <div className={styles.grid}>
        <div className={styles.about}><Link className={styles.brand} href="/" aria-label="Natzumi y Mathias, inicio"><span><Image src="/icon.png" alt="" width={48} height={48} unoptimized /></span><strong>Natzumi &amp; Mathias</strong></Link><p>Ropa infantil de calidad desde Gamarra, Lima.<br />Tallas 4 a 12 para niñas y niños.</p></div>
        <div className={styles.links}><h2>Colecciones</h2><Link href="/catalogo?genero=girls"><span className={styles.pink}><FooterIcon name="heart" /></span>Natzumi (Niñas)</Link><Link href="/catalogo?genero=boys"><span className={styles.blue}><FooterIcon name="heart" /></span>Mathias (Niños)</Link><Link href="/#tallas"><span className={styles.lavender}><FooterIcon name="tag" /></span>Guía de Tallas</Link></div>
        <div className={styles.links}><h2>Contacto</h2><p><span className={styles.pink}><FooterIcon name="pin" /></span>Gamarra, La Victoria, Lima</p><a href="tel:+51987654321"><span className={styles.lavender}><FooterIcon name="phone" /></span>+51 987 654 321</a><p><span className={styles.lavender}><FooterIcon name="clock" /></span>Lun–Sáb 8AM–6PM</p><a className={styles.whatsapp} href={contact} target="_blank" rel="noopener noreferrer"><FooterIcon name="whatsapp" />Escríbenos por WhatsApp</a></div>
      </div>
      <div className={styles.bottom}><p>© 2026 Natzumi &amp; Mathias – Ropa Infantil. Todos los derechos reservados.</p><nav aria-label="Información de la tienda"><Link href="/envios">Envíos</Link><Link href="/envios#shipping-faq">Preguntas frecuentes</Link><Link href="/contacto">Contacto</Link></nav></div>
    </div>
  </footer>;
}
