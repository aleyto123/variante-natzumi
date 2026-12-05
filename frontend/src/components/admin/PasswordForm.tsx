"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {api,clearTokens} from "@/lib/api";
import {errorMessage} from "@/lib/operations";
import styles from "./Admin.module.css";
export default function PasswordForm(){const router=useRouter(),[error,setError]=useState(""),[busy,setBusy]=useState(false);return <section className={styles.card} style={{marginTop:24}}><h2>Cambiar contraseña</h2><form onSubmit={async e=>{e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);setError("");try{await api.post("/account/password",fields);clearTokens();router.replace("/login");}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}}><label>Contraseña actual<input required type="password" name="current_password" autoComplete="current-password"/></label><label>Nueva contraseña<input required type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password"/></label>{error&&<p role="alert">{error}</p>}<button disabled={busy} className={styles.primary}>Guardar e iniciar sesión nuevamente</button></form></section>;}
