import Image from "next/image";
import Link from "next/link";
import { ContactIcon } from "./ContactIllustrations";
import styles from "./Shipping.module.css";

const ICON_PATHS = {
  truck: <><path d="M2 5h12v13H2V5Zm12 4h4l4 5v4h-2m-6 0h2" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
  tag: <><path d="m3 12 9-9h9v9l-9 9-9-9Z" /><circle cx="17" cy="7" r="1" /></>,
  layers: <path d="m12 2 10 5-10 5L2 7l10-5ZM2 12l10 5 10-5M2 17l10 5 10-5" />,
  card: <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="M2 9h20" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
};

function ShippingIcon({ name }: { name: keyof typeof ICON_PATHS }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON_PATHS[name]}
  </svg>;
}

const DELIVERY_OPTIONS = [
  { icon: <ContactIcon name="clock" />, label: "Lima Metropolitana", title: "24–48 horas", description: "Entrega a domicilio de lunes a sábado, previa coordinación." },
  { icon: <ShippingIcon name="truck" />, label: "Provincias", title: "2–5 días hábiles", description: "Envíos por Shalom u Olva Courier según la mejor cobertura." },
  { icon: <ContactIcon name="store" />, label: "Recojo en Gamarra", title: "Sin costo", description: "Recoge tu compra coordinando fecha y horario con nuestro equipo." },
];
const RATES = [
  ["Lima centro y distritos cercanos", "Desde S/ 10"],
  ["Lima Metropolitana", "Desde S/ 12"],
  ["Callao y zonas periféricas", "Desde S/ 15"],
  ["Provincias por agencia", "Desde S/ 12"],
];
const STEPS = [
  { icon: <ContactIcon name="shirt" />, text: "Elige prendas, talla, color y cantidad." },
  { icon: <ContactIcon name="whatsapp" />, text: "Confirma el pedido y tu dirección por WhatsApp." },
  { icon: <ShippingIcon name="card" />, text: "Realiza el pago con el medio coordinado." },
  { icon: <ContactIcon name="boxes" />, text: "Recibe la constancia de despacho por WhatsApp." },
];

export default function Shipping({ contact }: { contact: string }) {
  const questions = [
    { icon: <ShippingIcon name="truck" />, question: "¿A qué zonas realizan envíos?", preview: "Enviamos a Lima Metropolitana, Callao y provincias, según la cobertura.", answer: "Para provincias coordinamos con Shalom u Olva Courier, según el destino." },
    { icon: <ContactIcon name="clock" />, question: "¿Cuánto demora en llegar mi pedido?", preview: "De 24 a 48 horas en Lima Metropolitana y de 2 a 5 días hábiles en provincias.", answer: "Confirmamos el plazo de tu entrega por WhatsApp antes del pago." },
    { icon: <ShippingIcon name="card" />, question: "¿Cuándo se confirma el costo del envío?", preview: "Confirmamos el costo por WhatsApp antes del pago.", answer: "Las tarifas publicadas son referenciales. El importe final depende del destino, el peso y el volumen." },
    { icon: <ContactIcon name="whatsapp" />, question: "¿Cómo puedo hacer seguimiento a mi pedido?", preview: "Te enviamos la constancia de despacho por WhatsApp.", answer: <>También puedes iniciar sesión y abrir <Link href="/mi-cuenta#pedidos">Mis pedidos</Link> para consultar tus compras. Si tienes dudas, <a href={contact} target="_blank" rel="noopener noreferrer">escríbenos</a>.</> },
    { icon: <ContactIcon name="store" />, question: "¿Puedo recoger mi pedido?", preview: "El recojo en Gamarra es sin costo.", answer: <>Coordina la fecha y el horario con nuestro equipo por <a href={contact} target="_blank" rel="noopener noreferrer">WhatsApp</a>.</> },
    { icon: <ContactIcon name="pin" />, question: "¿Qué ocurre si no estoy en casa?", preview: "Puedes coordinar la entrega con nuestro equipo.", answer: <>Comunícate por <a href={contact} target="_blank" rel="noopener noreferrer">WhatsApp</a> para coordinar.</> },
  ];

  return <main id="contenido" className={styles.page}>
    <section className={styles.hero} aria-labelledby="shipping-title">
      <div className={styles.heroInner}>
        <nav className={styles.breadcrumb} aria-label="Ruta de navegación"><Link href="/">Inicio</Link><span aria-hidden="true"> / </span><span aria-current="page">Envíos</span></nav>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrowPill}>Despachos seguros y acompañados</p>
          <h1 id="shipping-title">Llegamos a todo el Perú</h1>
          <p className={styles.intro}>Los plazos y las tarifas de esta página son referenciales. Confirmamos el plazo y el costo de tu envío por WhatsApp antes del pago.</p>
          <Link href="/mi-cuenta#pedidos" className={styles.primary}><ContactIcon name="boxes" /> Consultar mis pedidos</Link>
        </div>
        <Image className={styles.heroArt} src="/landing/shipping-peru.webp" alt="" width={1200} height={800}
          sizes="(max-width: 720px) 92vw, (max-width: 1400px) 45vw, 600px" priority unoptimized />
      </div>
    </section>

    <div className={styles.content}>
      <section className={styles.deliveryOptions} aria-label="Modalidades y plazos referenciales de entrega">
        {DELIVERY_OPTIONS.map(option => <article className={styles.deliveryCard} key={option.label}>
          <span className={styles.deliveryIcon}>{option.icon}</span>
          <div>
            <p className={styles.eyebrow}>{option.label}</p>
            <h2>{option.title}</h2>
            <p className={styles.deliveryDescription}>{option.description}</p>
          </div>
        </article>)}
      </section>

      <div className={styles.informationGrid}>
        <section className={styles.rateCard} aria-labelledby="shipping-rates">
          <p className={styles.eyebrow}><ShippingIcon name="tag" /> Costos referenciales</p>
          <h2 id="shipping-rates">Tarifas de despacho</h2>
          <dl className={styles.rates}>{RATES.map(([destination, price]) => <div key={destination}><dt>{destination}</dt><dd>{price}</dd></div>)}</dl>
          <p className={styles.rateNote}><ShippingIcon name="info" /> La tarifa final depende del destino, peso y volumen. Te confirmamos el costo y el plazo por WhatsApp antes del pago.</p>
        </section>
        <section className={styles.stepsCard} aria-labelledby="shipping-steps">
          <p className={styles.eyebrow}><ShippingIcon name="layers" /> Cómo funciona</p>
          <h2 id="shipping-steps">Tu pedido en cuatro pasos</h2>
          <ol className={styles.steps} role="list">{STEPS.map((step, index) => <li key={step.text}>
            <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>
            <div className={styles.stepText}>{step.icon}<span>{step.text}</span></div>
          </li>)}</ol>
        </section>
      </div>

      <section id="shipping-faq" className={styles.faq} aria-labelledby="shipping-faq-title">
        <p className={styles.eyebrowPill}>Preguntas frecuentes</p>
        <h2 id="shipping-faq-title">Todo lo que necesitas saber</h2>
        <div className={styles.questions}>{questions.map(item => <details key={item.question}>
          <summary>
            <span className={styles.questionIcon}>{item.icon}</span>
            <span className={styles.questionCopy}><strong>{item.question}</strong><span>{item.preview}</span></span>
            <span className={styles.chevron}><ShippingIcon name="chevron" /></span>
          </summary>
          <p className={styles.answer}>{item.answer}</p>
        </details>)}</div>
      </section>
    </div>
  </main>;
}
