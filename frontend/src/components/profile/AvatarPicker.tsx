"use client";

import { useId, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/operations";
import { ProfileAvatar } from "./ProfileAvatar";
import styles from "./AvatarPicker.module.css";

const choices = [
  "Hombre con camisa lavanda", "Hombre con camisa verde", "Hombre con camisa terracota",
  "Hombre con camisa azul petróleo", "Hombre con camisa mostaza",
  "Mujer con camisa frambuesa", "Mujer con camisa menta", "Mujer con camisa terracota",
  "Mujer con camisa verde salvia", "Mujer con camisa cobalto",
];

export function AvatarPicker({ avatarId }: { avatarId?: number | null }) {
  const group = useId();
  const [draft, setDraft] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const current = saved ?? avatarId;
  const selected = draft ?? current;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || selected === current || busy) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.patch<{ avatar_id: number }>("/account/avatar", { avatar_id: selected });
      setSaved(data.avatar_id);
      setDraft(null);
      setNotice("Avatar actualizado.");
      window.dispatchEvent(new Event("nm-auth"));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return <details className={styles.picker}>
    <summary>Cambiar avatar</summary>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <legend>Elige tu imagen de perfil</legend>
        <div className={styles.options}>
          {choices.map((label, index) => {
            const id = index + 1;
            return <label key={id} className={styles.option} title={label}>
              <input type="radio" name={group} value={id} aria-label={label} checked={selected === id}
                onChange={() => { setDraft(id); setNotice(""); }} />
              <span className={styles.thumbnail}><ProfileAvatar id={id} size={84} /></span>
            </label>;
          })}
        </div>
      </fieldset>
      <button type="submit" className={styles.save} disabled={busy || !selected || selected === current}>
        {busy ? "Guardando…" : "Guardar avatar"}
      </button>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  </details>;
}
