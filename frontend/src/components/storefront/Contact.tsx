"use client";

import { useState, type FormEvent } from "react";
import styles from "./Contact.module.css";
import { BoutiqueArt, ClothingRack, ContactIcon } from "./ContactIllustrations";

type ContactFields = { name: string; phone: string; email: string; message: string };

export function buildContactUrl(contact: string, fields: ContactFields): string {
  const lines = ["Hola, Natzumi & Mathias. Quisiera hacer una consulta.", "", `Nombre: ${fields.name.trim()}`];
  if (fields.phone.trim()) lines.push(`Celular: ${fields.phone.trim()}`);
  if (fields.email.trim()) lines.push(`Correo: ${fields.email.trim()}`);
  lines.push("", fields.message.trim());
  const url = new URL(contact);
  url.searchParams.set("text", lines.join("\n"));
  return url.toString();
}

export default function Contact({ contact }: { contact: string }) {
  const [fields, setFields] = useState<ContactFields>({ name: "", phone: "", email: "", message: "" });
  const [error, setError] = useState("");
  const [draftUrl, setDraftUrl] = useState("");

  function updateField(field: keyof ContactFields, value: string) {
    setFields(previous => ({ ...previous, [field]: value }));
    setError("");
    setDraftUrl("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fields.name.trim() || !fields.message.trim()) {
      setError("Completa tu nombre y el mensaje para preparar la consulta.");
      return;
    }
    const digits = fields.phone.replace(/\D/g, "");
    if (fields.phone.trim() && (digits.length < 7 || digits.length > 15 || !/^[+\d\s().-]+$/.test(fields.phone))) {
      setError("Revisa tu celular e incluye entre 7 y 15 dígitos.");
      return;
    }
    const url = buildContactUrl(contact, fields);
    setDraftUrl(url);
    // noopener puede devolver null incluso cuando el navegador abre la ventana.
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return <main id="contenido" className={styles.page}>
    <div className={styles.container}>
      <header className={styles.heading}>
        <p>Estamos para ayudarte</p><h1>Hablemos de tu pedido <span aria-hidden="true">♡</span></h1>
        <div className={styles.intro}>Escríbenos para consultas de stock, tallas, pedidos por mayor y el estado de tu envío.</div>
        <ClothingRack />
      </header>

      <div className={styles.contactGrid}>
        <section className={styles.formCard} aria-labelledby="contact-form-title">
          <div className={styles.cardHeading}><span className={styles.headingIcon}><ContactIcon name="message" /></span><div><h2 id="contact-form-title">Prepara tu consulta</h2><p id="contact-whatsapp-help">Cuéntanos qué necesitas. Podrás revisar tu consulta antes de enviarla por WhatsApp.</p></div></div>
          <form onSubmit={submit}>
            <div className={styles.nameRow}>
              <label htmlFor="contact-name"><span>Nombre <b aria-hidden="true">*</b></span><span className={styles.inputWrap}><ContactIcon name="user" /><input id="contact-name" name="name" autoComplete="name" placeholder="Tu nombre" required maxLength={100} value={fields.name} onChange={event => updateField("name", event.target.value)} /></span></label>
              <label htmlFor="contact-phone"><span>Celular (opcional)</span><span className={styles.inputWrap}><ContactIcon name="whatsapp" /><input id="contact-phone" name="phone" type="tel" autoComplete="tel" placeholder="+51 999 999 999" maxLength={25} value={fields.phone} onChange={event => updateField("phone", event.target.value)} /></span></label>
            </div>
            <label htmlFor="contact-email"><span>Correo (opcional)</span><span className={styles.inputWrap}><ContactIcon name="email" /><input id="contact-email" name="email" type="email" autoComplete="email" placeholder="nombre@correo.com" maxLength={254} value={fields.email} onChange={event => updateField("email", event.target.value)} /></span></label>
            <label htmlFor="contact-message"><span>Mensaje <b aria-hidden="true">*</b></span><span className={`${styles.inputWrap} ${styles.messageWrap}`}><ContactIcon name="edit" /><textarea id="contact-message" name="message" placeholder={"Cuéntanos cómo podemos ayudarte\n(Ej. stock, talla, pedido por mayor, estado de envío, etc.)"} required maxLength={2000} rows={3} value={fields.message} onChange={event => updateField("message", event.target.value)} /></span></label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.submitButton} type="submit" aria-describedby="contact-whatsapp-help"><ContactIcon name="whatsapp" />Abrir consulta en WhatsApp</button>
            {draftUrl && <div className={styles.draftNotice}>
              <p role="status">Tu borrador está listo. Si WhatsApp no se abrió, puedes continuar desde esta pestaña.</p>
              <a href={draftUrl}>Abrir el borrador en esta pestaña</a>
            </div>}
          </form>
        </section>

        <aside className={styles.visitCard} aria-labelledby="visit-title">
          <div className={styles.cardHeading}><span className={`${styles.headingIcon} ${styles.locationIcon}`}><ContactIcon name="pin" /></span><div><h2 id="visit-title">Visítanos en Gamarra, La Victoria</h2><p>Lima, Perú. La dirección exacta se confirma por WhatsApp antes de tu visita.</p></div></div>
          <div className={styles.visitBody}><div className={styles.visitDetails}>
            <div><ContactIcon name="clock" /><div><h3>Horarios de atención</h3><p><strong>Lunes a sábado:</strong> 8:00 a. m. – 6:00 p. m.<br /><strong>Domingos:</strong> Atención online</p></div></div>
            <div><ContactIcon name="whatsapp" /><div><h3>WhatsApp</h3><a href={contact} target="_blank" rel="noopener noreferrer">+51 987 654 321</a></div></div>
            <div><ContactIcon name="store" /><div><h3>Zona comercial</h3><p>Gamarra, La Victoria – Lima</p></div></div>
          </div><BoutiqueArt /></div>
          <a className={styles.chatButton} href={contact} target="_blank" rel="noopener noreferrer"><ContactIcon name="whatsapp" />Conversar ahora</a>
        </aside>
      </div>

      <ul className={styles.benefits} aria-label="Cómo podemos ayudarte">{([
        ["lightning", "Respuesta rápida", "Te atendemos en el menor tiempo."],
        ["whatsapp", "Atención por WhatsApp", "Conversación directa y personalizada."],
        ["shirt", "Consultas de tallas", "Te ayudamos a elegir la talla ideal."],
        ["boxes", "Pedidos por mayor", "Cotiza con nosotros y recibe asesoría."],
      ] as const).map(([icon, title, detail]) => <li key={title}><span><ContactIcon name={icon} /></span><div><h2>{title}</h2><p>{detail}</p></div></li>)}</ul>

      <div className={styles.map}>
        <a className={styles.mapLink} href="https://www.google.com/maps/search/?api=1&query=Gamarra%2C%20La%20Victoria%2C%20Lima%2C%20Per%C3%BA" target="_blank" rel="noopener noreferrer"><strong>Gamarra</strong><span>La Victoria, Lima, Perú</span><span>Abrir en Maps</span></a>
        <iframe title="Ubicación referencial de Gamarra, La Victoria, Lima" src="https://www.google.com/maps?q=Gamarra%2C%20La%20Victoria%2C%20Lima%2C%20Per%C3%BA&z=14&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </div>
    </div>
  </main>;
}
