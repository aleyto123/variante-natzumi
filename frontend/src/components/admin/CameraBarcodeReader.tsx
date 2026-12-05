"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import type { DecodeHintType as ZXingHint } from "@zxing/library";
import styles from "./Admin.module.css";
import scanner from "./Scanner.module.css";
import OwnerIcon from "./OwnerIcon";

function cameraError(cause: unknown): string {
  if (cause instanceof DOMException) {
    if (cause.name === "NotAllowedError") return "Permite que este sitio use la cámara en el navegador.";
    if (cause.name === "NotFoundError" || cause.name === "OverconstrainedError") {
      return "No se encontró esa cámara. Revisa la conexión o selecciona otra.";
    }
    if (cause.name === "NotReadableError") return "La cámara no se pudo abrir. Cierra las otras aplicaciones que la usan.";
  }
  return "No se pudo iniciar el escaneo con cámara.";
}

export default function CameraBarcodeReader({ onScan, framed = false }: { onScan: (code: string) => void; framed?: boolean }) {
  const preview = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const controls = useRef<IScannerControls | null>(null);
  const sequence = useRef(0);
  const callback = useRef(onScan);
  callback.current = onScan;
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [status, setStatus] = useState<"idle" | "authorizing" | "starting" | "ready">("idle");
  const [error, setError] = useState("");
  const selectedCamera = devices.find(device => device.deviceId === deviceId);

  const release = useCallback(() => {
    sequence.current += 1;
    controls.current?.stop();
    controls.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    preview.current?.replaceChildren();
  }, []);

  const listDevices = useCallback(async () => {
    const current = sequence.current;
    try {
      const all = await navigator.mediaDevices?.enumerateDevices();
      if (current !== sequence.current) return;
      const cameras = all?.filter(device =>
        device.kind === "videoinput" && device.label && device.deviceId && device.deviceId !== "default"
      ) ?? [];
      setDevices(cameras);
      setDeviceId(previous => cameras.some(camera => camera.deviceId === previous) ? previous : "");
    } catch {
      if (current !== sequence.current) return;
      setDevices([]);
      setDeviceId("");
    }
  }, []);

  useEffect(() => {
    const media = navigator.mediaDevices;
    void listDevices();
    media?.addEventListener("devicechange", listDevices);
    return () => {
      media?.removeEventListener("devicechange", listDevices);
      release();
    };
  }, [listDevices, release]);

  function cameraApi() {
    if (window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === "function") {
      return navigator.mediaDevices;
    }
    setError("Abre el panel en localhost o HTTPS para usar la cámara.");
    return null;
  }

  async function authorizeCameras() {
    setError("");
    const mediaDevices = cameraApi();
    if (!mediaDevices) return;
    setStatus("authorizing");
    const current = sequence.current;
    let temporaryStream: MediaStream | undefined;
    try {
      temporaryStream = await mediaDevices.getUserMedia({ audio: false, video: true });
      if (current !== sequence.current) return;
      stream.current = temporaryStream;
      await listDevices();
    } catch (cause) {
      if (current === sequence.current) setError(cameraError(cause));
    } finally {
      temporaryStream?.getTracks().forEach(track => track.stop());
      if (stream.current === temporaryStream) stream.current = null;
      if (current === sequence.current) setStatus("idle");
    }
  }

  async function start() {
    setError("");
    if (!selectedCamera) return;
    const mediaDevices = cameraApi();
    if (!mediaDevices) return;

    release();
    const current = sequence.current;
    setStatus("starting");
    try {
      const media = await mediaDevices.getUserMedia({
        audio: false,
        video: {
          deviceId: { exact: selectedCamera.deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (current !== sequence.current) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = media;
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (current !== sequence.current) return;
        release();
        setStatus("idle");
        setError("La cámara se desconectó. Vuelve a conectarla, actualiza la lista y selecciónala.");
        void listDevices();
      }, { once: true });
      void listDevices();
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import("@zxing/browser"), import("@zxing/library"),
      ]);
      if (current !== sequence.current || !preview.current) return;
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.setAttribute("aria-label", "Vista de la cámara");
      Object.assign(video.style, { width: "100%", maxHeight: "300px", background: "#111", borderRadius: "12px" });
      preview.current.replaceChildren(video);

      const hints = new Map<ZXingHint, unknown>([
        [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_39, BarcodeFormat.ITF]],
        [DecodeHintType.TRY_HARDER, true],
      ]);
      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 150, delayBetweenScanSuccess: 250,
      });
      let lastCode = "";
      let missingSince: number | null = null;
      const session = await reader.decodeFromStream(media, video, result => {
        if (current !== sequence.current) return;
        const code = result?.getText().trim();
        if (!code) {
          missingSince ??= performance.now();
          if (performance.now() - missingSince >= 800) lastCode = "";
          return;
        }
        missingSince = null;
        if (code === lastCode) return;
        lastCode = code;
        callback.current(code);
      });
      if (current !== sequence.current) {
        session.stop();
        return;
      }
      controls.current = session;
      setStatus("ready");
    } catch (cause) {
      if (current !== sequence.current) return;
      release();
      setStatus("idle");
      setError(cameraError(cause));
      void listDevices();
    }
  }

  const showingPreview = status === "starting" || status === "ready";

  return (
    <section className={styles.card} aria-label="Escáner por cámara" style={{ marginBottom: 20 }}>
      <h2>Elegir cámara</h2>
      <p>Para usar el celular por USB, activa «Cámara web» en el teléfono si aparece esa opción. Luego actualiza la lista y selecciona el celular.</p>
      <div className={`${styles.actions} ${styles.scannerControls}`}>
        <label>Cámara
          <select value={deviceId} onChange={e => setDeviceId(e.target.value)} disabled={status !== "idle"}>
            <option value="">Selecciona una cámara</option>
            {devices.map(device => (
              <option key={device.deviceId} value={device.deviceId}>{device.label}</option>
            ))}
          </select>
        </label>
        {status === "idle" ? (
          <>
            <button type="button" data-camera-action="open" className={styles.primary} disabled={!selectedCamera} onClick={() => void start()}>Abrir cámara</button>
            <button type="button" data-camera-action="refresh" className={styles.secondary} onClick={() => { setError(""); void listDevices(); }}>Actualizar cámaras</button>
            {devices.length === 0 && <button type="button" data-camera-action="authorize" className={styles.secondary} onClick={() => void authorizeCameras()}>Permitir acceso a cámaras</button>}
          </>
        ) : (
          <button type="button" className={styles.secondary} onClick={() => { release(); setStatus("idle"); }}>
            {status === "ready" ? "Cerrar cámara" : "Cancelar"}
          </button>
        )}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {status === "authorizing" && <p role="status">Esperando permiso del navegador para identificar las cámaras.</p>}
      {showingPreview && (!framed || status === "ready") && <p role="status">{status === "starting" ? "Abriendo cámara…" : "Apunta a la etiqueta. Retírala un momento antes de volver a leer la misma prenda."}</p>}
      {framed ? <div className={scanner.cameraFrame} data-ready={status === "ready"}>
        <div ref={preview} hidden={!showingPreview} className={scanner.videoPreview} />
        <span className={scanner.frameGuide} aria-hidden="true" />
        {status !== "ready" && <div className={scanner.previewHint}>
          <OwnerIcon name="scan" />
          <strong>{status === "starting" ? <span role="status">Abriendo cámara…</span> : "Vista de la cámara"}</strong>
          <p>Aquí se verá la imagen para escanear el código del producto o lote.</p>
        </div>}
      </div> : <div ref={preview} hidden={!showingPreview} />}
    </section>
  );
}
