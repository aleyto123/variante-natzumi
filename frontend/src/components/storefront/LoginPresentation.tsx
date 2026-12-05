"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEventHandler } from "react";
import styles from "./LoginPresentation.module.css";

type IconName = "lock" | "mail" | "eye" | "entry" | "truck" | "shield" | "box" | "bag" | "crown" | "user" | "userAdd" | "phone" | "pin";
function LoginIcon({ name, visible = false }: { name: IconName; visible?: boolean }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "lock" && <><rect x="5" y="10" width="14" height="12" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v3" /><circle cx="12" cy="15" r=".8" /></>}
    {name === "mail" && <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m3 6 9 7 9-7" /></>}
    {name === "eye" && <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{!visible && <path d="m3 3 18 18" />}</>}
    {name === "entry" && <><path d="M10 4h10v16H10M2 12h12m-4-4 4 4-4 4" /></>}
    {name === "truck" && <><path d="M2 4h12v13H2V4Zm12 5h4l4 5v3h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>}
    {name === "shield" && <path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 9 3 3 5-6" />}
    {name === "box" && <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10L3 7m9 5 9-5m-9 5v10M7.5 4.5l9 5v4" />}
    {name === "bag" && <><path d="M5 7h14l2 15H3L5 7Z" /><path d="M8 8V6a4 4 0 0 1 8 0v2m-8 5c2 3 6 3 8 0" /></>}
    {name === "crown" && <path d="m3 6 4 4 5-7 5 7 4-4-3 14H6L3 6Zm3 10h12" />}
    {name === "user" && <><circle cx="12" cy="7" r="4" /><path d="M4 22v-3a8 8 0 0 1 16 0v3H4Z" /></>}
    {name === "userAdd" && <><circle cx="10" cy="6" r="4" /><path d="M16 14a8 8 0 0 0-14 5v3h12m5-11v10m-5-5h10" /></>}
    {name === "phone" && <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M10 5h4m-3 14h2" /></>}
    {name === "pin" && <><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Z" /><circle cx="12" cy="9" r="2.5" /></>}
  </svg>;
}

function ClothingOrbit({ front = false }: { front?: boolean }) {
  return <svg className={`${styles.orbit} ${front ? styles.orbitFront : ""}`} viewBox="0 0 560 330" fill="none" aria-hidden="true"><g transform="rotate(-16 280 165)"><ellipse cx="280" cy="165" rx="262" ry="69" /><ellipse className={styles.orbitLight} cx="280" cy="165" rx="262" ry="69" pathLength="100" /></g></svg>;
}

function LoginClothing({ registering }: { registering: boolean }) {
  return <div className={styles.art} aria-hidden="true">
    <span className={styles.cloud} /><span className={styles.cloudRight} />
    <span className={styles.pedestal} />
    <ClothingOrbit />
    <div className={styles.hoodie}><Image src="/products/floating/polera-osito.webp" alt="" fill sizes="(max-width: 900px) 180px, 300px" priority /></div>
    <div className={styles.dress}><Image src="/products/floating/vestido-mariposa.webp" alt="" fill sizes="(max-width: 900px) 180px, 280px" priority /></div>
    <ClothingOrbit front />
    <span className={styles.bag}><LoginIcon name={registering ? "userAdd" : "bag"} /></span>{!registering && <span className={styles.delivery}><LoginIcon name="truck" /></span>}
    <span className={styles.sparkle}>✦</span><span className={styles.sparkleRight}>✦</span>
  </div>;
}

type Props = { mode: "login" | "register"; busy: boolean; error: string; nextQuery: string; onSubmit: FormEventHandler<HTMLFormElement> };
export default function LoginPresentation({ mode, busy, error, nextQuery, onSubmit }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const registering = mode === "register";
  const emailId = registering ? "register-email" : "login-username";
  const passwordId = registering ? "register-password" : "login-password";
  return <main id="contenido" className={`${styles.page} ${registering ? styles.registerMode : ""}`}>
    <div className={styles.container}>
      <div className={styles.panel}>
        <section className={styles.welcome} aria-labelledby="login-welcome">
          <p className={styles.welcomeBadge}><LoginIcon name={registering ? "userAdd" : "crown"} />{registering ? "Únete a nuestra familia" : "Bienvenido de nuevo"}</p>
          <h1 id="login-welcome">{registering ? <>Crea tu <span>cuenta</span></> : <>Inicia sesión en<br />{" "}tu <span>cuenta</span></>}</h1>
          <p className={styles.intro}>{registering ? "Guarda tus datos, sigue tus pedidos y compra más rápido." : "Accede a tus pedidos, revisa el estado de tus envíos y disfruta de una compra más rápida."}</p>
          <LoginClothing registering={registering} />
        </section>
        <section className={styles.formCard} aria-labelledby="login-form-title">
          <span className={styles.lockBadge}><LoginIcon name={registering ? "userAdd" : "lock"} /></span>
          <h2 id="login-form-title">{registering ? "Crea tu cuenta" : "Iniciar sesión"}</h2>
          <p className={styles.formIntro}>{registering ? "Completa tus datos para registrarte." : "Ingresa con tu correo o nombre de usuario."}</p>
          <form onSubmit={onSubmit} aria-busy={busy}>
            {registering && <label htmlFor="register-name"><span><LoginIcon name="user" />Nombre completo</span><input id="register-name" name="full_name" required minLength={2} maxLength={150} autoComplete="name" placeholder="Tu nombre y apellidos" disabled={busy} /></label>}
            <label htmlFor={emailId}><span><LoginIcon name="mail" />{registering ? "Correo" : "Correo o usuario"}</span><input id={emailId} name="email" type={registering ? "email" : "text"} required maxLength={255} autoComplete={registering ? "email" : "username"} placeholder={registering ? "ejemplo@correo.com" : "Tu correo o usuario"} autoCapitalize="none" spellCheck={false} disabled={busy} /></label>
            <div className={styles.passwordField}>
              <label htmlFor={passwordId}><span><LoginIcon name="lock" />Contraseña</span><input id={passwordId} name="password" type={showPassword ? "text" : "password"} required minLength={registering ? 8 : 1} maxLength={72} autoComplete={registering ? "new-password" : "current-password"} placeholder={registering ? "Crea una contraseña" : "Tu contraseña"} aria-describedby={registering ? "register-password-help" : undefined} disabled={busy} /></label>
              <button type="button" className={styles.passwordToggle} onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} aria-controls={passwordId}><LoginIcon name="eye" visible={showPassword} /></button>
            </div>
            {registering && <>
              <p id="register-password-help" className={styles.passwordHelp}>Usa al menos 8 caracteres.</p>
              <label htmlFor="register-phone"><span><LoginIcon name="phone" />Celular</span><input id="register-phone" name="phone" type="tel" required minLength={7} maxLength={40} autoComplete="tel" placeholder="+51 999 999 999" disabled={busy} /></label>
              <label htmlFor="register-address"><span><LoginIcon name="pin" />Dirección (opcional)</span><input id="register-address" name="address" maxLength={300} autoComplete="street-address" placeholder="Tu dirección" disabled={busy} /></label>
            </>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.submit} type="submit" disabled={busy}><LoginIcon name={registering ? "userAdd" : "entry"} />{busy ? (registering ? "Creando cuenta…" : "Ingresando…") : (registering ? "Crear cuenta" : "Ingresar")}</button>
          </form>
          <p className={styles.register}>{registering ? "¿Ya tienes cuenta?" : "¿Primera vez aquí?"} <Link href={`${registering ? "/login" : "/registro"}${nextQuery}`}>{registering ? "Inicia sesión" : "Regístrate"}</Link></p>
          <div className={styles.divider} aria-hidden="true" />
          <Link className={styles.explore} href="/"><span aria-hidden="true">←</span>Seguir explorando la tienda</Link>
        </section>
      </div>
      <ul className={styles.benefits} aria-label="Beneficios de la tienda">{([
        ["truck", "Envíos a todo el Perú", "Rápido y seguro"],
        ["shield", "Pagos 100% seguros", "Protegemos tu compra"],
        ["box", "Calidad garantizada", "Ropa cómoda y duradera"],
      ] as const).map(([icon, title, description]) => <li key={icon}><LoginIcon name={icon} /><div><h2>{title}</h2><p>{description}</p></div></li>)}</ul>
    </div>
    <svg className={styles.bear} viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><circle cx="28" cy="27" r="15" /><circle cx="92" cy="27" r="15" /><ellipse cx="60" cy="65" rx="47" ry="43" fill="#f7e9ff" /><circle cx="43" cy="59" r="3" fill="currentColor" /><circle cx="77" cy="59" r="3" fill="currentColor" /><path d="M54 71q6-8 12 0l-6 5-6-5Zm6 5v5m-12-2q6 11 12 2 6 9 12-2" /><ellipse cx="31" cy="75" rx="7" ry="4" fill="#eeade3" stroke="none" /><ellipse cx="89" cy="75" rx="7" ry="4" fill="#eeade3" stroke="none" /></svg>
    <svg className={styles.plane} viewBox="0 0 160 120" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m94 37 51-21-25 47-7-18-19-8Zm19 8 32-29m-32 29-7 15 14-11" /><path d="M102 72c-20 56-69 25-44 8 20-14 19 37-57 30" strokeDasharray="5 6" /></svg>
  </main>;
}
