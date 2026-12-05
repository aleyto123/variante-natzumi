"use client";

import { useId, useRef, useState } from "react";
import OwnerIcon from "./OwnerIcon";
import { HELP_GUIDES, isGuideForPage, searchHelpGuides, type HelpGuide } from "./helpGuides";
import styles from "./AdminHelp.module.css";

function GuideList({ title, guides }: { title: string; guides: HelpGuide[] }) {
  if (guides.length === 0) return null;

  return <section className={styles.guideSection}>
    <h3>{title}</h3>
    <div className={styles.guideList}>
      {guides.map(guide => <details key={guide.title} className={styles.guide}>
        <summary>
          <span><small>{guide.module}</small><strong>{guide.title}</strong></span>
          <OwnerIcon name="chevron" />
        </summary>
        <ol>
          {guide.steps.map(step => <li key={step}>{step}</li>)}
        </ol>
      </details>)}
    </div>
  </section>;
}

export default function AdminHelp({
  pathname,
  canOpen,
}: {
  pathname: string;
  canOpen: (path: string, permission: string) => boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const available = HELP_GUIDES.filter(guide =>
    canOpen(guide.path, guide.permission) &&
    (!guide.extraPermission || canOpen(guide.path, guide.extraPermission))
  );
  const current = available.filter(guide => isGuideForPage(guide, pathname));
  const other = available.filter(guide => !isGuideForPage(guide, pathname));
  const searching = query.trim() !== "";
  const matches = searching ? searchHelpGuides([...current, ...other], query) : [];

  return <>
    <button
      type="button"
      className={styles.launcher}
      aria-haspopup="dialog"
      aria-controls={id}
      onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}
    >
      <span className={styles.icon}><OwnerIcon name="support" /></span>
      <span><strong>¿Necesitas ayuda?</strong><small>Guías del panel</small></span>
    </button>
    <dialog
      id={id}
      ref={dialog}
      className={styles.drawer}
      aria-labelledby={id + "-title"}
      onClose={() => { setOpen(false); setQuery(""); }}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <div><h2 id={id + "-title"}>Ayuda del panel</h2><p>Consulta los pasos sin salir de esta pantalla.</p></div>
          <button type="button" className={styles.close} aria-label="Cerrar ayuda" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <div className={styles.content}>
          <label className={styles.search}>
            <OwnerIcon name="search" />
            <input
              type="search"
              aria-label="Buscar en las guías"
              placeholder="Buscar por tema, por ejemplo stock"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </label>
          {open && (searching
            ? <>
                <p role="status" className={styles.resultCount}>
                  {matches.length ? `${matches.length} ${matches.length === 1 ? "guía encontrada" : "guías encontradas"}` : "No encontramos guías para esa búsqueda. Prueba con otra palabra."}
                </p>
                <GuideList title="Resultados" guides={matches} />
              </>
            : <>
                <GuideList title="En esta pantalla" guides={current} />
                <GuideList title={current.length ? "Otros temas" : "Guías disponibles"} guides={other} />
              </>
          )}
        </div>
      </div>
    </dialog>
  </>;
}
