"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import styles from "./Nami.module.css";

type ReplyLink = { label: string; href: string };
type SuggestedProduct = { name: string; href: string; price: string; details: string };
type Answer = { reply: string; links?: ReplyLink[]; products?: SuggestedProduct[] };
type Message = { role: "user" | "assistant"; content: string; links?: ReplyLink[]; products?: SuggestedProduct[] };

const questions = [
  { icon: "ruler", label: "Guía de tallas", prompt: "¿Qué talla elijo?" },
  { icon: "truck", label: "Plazos de envío", prompt: "¿Cuánto demora el envío?" },
  { icon: "card", label: "Medios de pago", prompt: "¿Cómo puedo pagar?" },
  { icon: "bag", label: "Buscar prendas", prompt: "Muéstrame prendas disponibles." },
  { icon: "orders", label: "Mis pedidos", prompt: "¿Cómo hago seguimiento a mi pedido?" },
] as const;
const maxLength = 600;

const icons = {
  chat: <><path d="M20.5 14.5a4 4 0 0 1-4 4H9l-5.5 3v-13a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4Z" /><path d="M8 11.5h.01m4 0h.01m4 0h.01" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  send: <path d="m21 3-6 18-3.5-8.5L3 9l18-6Zm0 0-9.5 9.5" />,
  ruler: <path d="m3 16 13-13 5 5L8 21l-5-5Zm9-9 2 2M9 10l2 2m-5 1 2 2" />,
  truck: <><path d="M2 5h12v12H2V5Zm12 4h4l4 5v3h-2m-6 0h2" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
  card: <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="M2 9h20M6 15h4" /></>,
  bag: <path d="M5 8h14l2 13H3L5 8Zm3 1V6a4 4 0 0 1 8 0v3" />,
  orders: <path d="M5 4h14v17H5zM9 4V2h6v2M8 10h8m-8 5h5" />,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  whatsapp: <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></>,
};

function ChatIcon({ name }: { name: keyof typeof icons }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

export default function Nami({ contact }: { contact: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const transcript = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, busy, open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  async function send(value: string) {
    const content = value.trim();
    if (!content || busy) return;

    const question: Message = { role: "user", content };
    const history = [...messages, question];
    setMessages(history);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post<Answer>("/assistant/chat", {
        messages: history.slice(-5).map(({ role, content }) => ({
          role,
          content: content.slice(0, maxLength),
        })),
      }, { auth: false });
      setMessages([...history, { role: "assistant", content: data.reply, links: data.links, products: data.products }]);
    } catch (cause) {
      setMessages(messages);
      setDraft(current => current || content);
      setError(cause instanceof ApiClientError && cause.status > 0
        ? cause.message
        : "No pudimos conectar con Nami. Intenta de nuevo o escríbenos por WhatsApp.");
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.widget} onKeyDown={event => {
    if (open && event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  }}>
    <button ref={button} className={styles.launcher} type="button"
      aria-expanded={open} aria-controls={open ? panelId : undefined} aria-label={open ? "Cerrar Nami" : "Abrir Nami"}
      onClick={() => open ? close() : setOpen(true)}>
      <span className={styles.launcherIcon}><ChatIcon name={open ? "close" : "chat"} /></span>
      <span>Nami</span>
    </button>
    {open && <section id={panelId} className={styles.panel} aria-labelledby={`${panelId}-title`}>
      <header className={styles.header}>
        <span className={styles.avatar}><ChatIcon name="chat" /></span>
        <div>
          <h2 id={`${panelId}-title`} ref={heading} tabIndex={-1}>Nami</h2>
          <p>Asistente de compras</p>
        </div>
        <button type="button" className={styles.close} onClick={close} aria-label="Cerrar conversación"><ChatIcon name="close" /></button>
      </header>
      <div className={styles.transcript} ref={transcript}>
        <div className={styles.log} role="log" aria-label="Conversación con Nami">
          <p className={styles.assistant}>¡Hola! Soy Nami. Puedo buscar prendas por talla o presupuesto y ayudarte con tu compra.</p>
          {messages.map((message, index) => message.role === "user"
            ? <p key={index} className={styles.customer}><span className={styles.srOnly}>Tú </span>{message.content}</p>
            : <div key={index} className={styles.reply}>
              <p className={styles.assistant}><span className={styles.srOnly}>Nami </span>{message.content}</p>
              {!!message.products?.length && <ul className={styles.recommendations} aria-label="Prendas sugeridas">
                {message.products.map(product => <li key={product.href}><Link href={product.href} onClick={close}>
                  <div><strong>{product.name}</strong><span>{product.details}</span></div>
                  <b>{product.price}</b>
                </Link></li>)}
              </ul>}
              {!!message.links?.length && <div className={styles.replyActions}>
                {message.links.map(link => <Link key={link.href} href={link.href} onClick={close}>{link.label}<ChatIcon name="arrow" /></Link>)}
              </div>}
            </div>)}
          {busy && <p className={styles.typing}>
            <span aria-hidden="true"><i /><i /><i /></span> Nami está respondiendo…
          </p>}
        </div>
        {messages.length === 0 && <div className={styles.suggestions} role="group" aria-label="Preguntas rápidas">
          {questions.map(question => <button key={question.label} type="button" disabled={busy}
            onClick={() => { heading.current?.focus(); void send(question.prompt); }}>
            <ChatIcon name={question.icon} />{question.label}
          </button>)}
        </div>}
      </div>
      <div className={styles.controls}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <form className={styles.form} onSubmit={event => {
          event.preventDefault();
          void send(draft);
        }}>
          <label className={styles.srOnly} htmlFor={`${panelId}-question`}>Tu pregunta para Nami</label>
          <input id={`${panelId}-question`} value={draft} maxLength={maxLength} autoComplete="off"
            placeholder="Escribe tu pregunta…" onChange={event => setDraft(event.target.value)} />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Enviar"><ChatIcon name="send" /></button>
        </form>
        <a className={styles.contact} href={contact} target="_blank" rel="noopener noreferrer"><ChatIcon name="whatsapp" /> Hablar por WhatsApp</a>
      </div>
    </section>}
  </div>;
}
