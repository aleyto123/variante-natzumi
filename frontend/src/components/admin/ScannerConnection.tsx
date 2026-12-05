"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import type DeviceScanner from "@point-of-sale/webhid-barcode-scanner";
import styles from "./Admin.module.css";
type State={connected:boolean;name:string;mode:string;baudRate:number|null;error:string;lastRead:string|null;ready:boolean;busy:boolean};
type Context=State&{connect:(mode:"hid"|"serial",baudRate?:number)=>void;disconnect:()=>void;subscribe:(handler:(code:string)=>void)=>()=>void};
const ScannerContext=createContext<Context|null>(null);
function retire(device:DeviceScanner|null){if(device){device.reconnect=async()=>{};void device.disconnect().catch(()=>{});}}
const initial:State={connected:false,name:"",mode:"",baudRate:null,error:"",lastRead:null,ready:false,busy:false};
export function ScannerProvider({children}:{children:React.ReactNode}){
 const [state,setState]=useState<State>(initial),listeners=useRef(new Set<(code:string)=>void>()),scanner=useRef<DeviceScanner|null>(null),alive=useRef(true),generation=useRef(0);
 useEffect(()=>{alive.current=true;setState(s=>({...s,ready:true}));return()=>{alive.current=false;generation.current++;retire(scanner.current);};},[]);
 async function connect(mode:"hid"|"serial",baudRate=9600){
  const version=++generation.current;
  const update=(patch:Partial<State>)=>{if(alive.current&&generation.current===version)setState(s=>({...s,...patch}));};
  update({busy:true,error:"",connected:false,lastRead:null});
  try{
   if(scanner.current){scanner.current.reconnect=async()=>{};await scanner.current.disconnect();}scanner.current=null;
   if(!window.isSecureContext)throw new Error("La conexión al lector requiere HTTPS o localhost.");
   if(!(mode==="hid"?"hid" in navigator:"serial" in navigator))throw new Error("Este navegador no admite esta conexión. Usa Chrome o Edge actualizado, o el modo teclado.");
   const module=mode==="hid"?await import("@point-of-sale/webhid-barcode-scanner"):await import("@point-of-sale/webserial-barcode-scanner");
   if(version!==generation.current||!alive.current)return;
   const device=new module.default(mode==="serial"?{baudRate}:{});scanner.current=device;
   device.addEventListener("connected",info=>{if(!alive.current||version!==generation.current){retire(device);return;}update({connected:true,busy:false,error:"",name:info.productName??(mode==="hid"?"Lector USB":"Lector serial"),mode,baudRate:mode==="serial"?baudRate:null});});
   device.addEventListener("disconnected",()=>update({connected:false,busy:false,error:"El lector se desconectó.",lastRead:null}));
   device.addEventListener("unsupported",()=>update({connected:false,busy:false,error:"El lector está en un modo no compatible. Usa HID POS, serial o entrada por teclado según su manual."}));
   device.addEventListener("barcode",event=>{if(!alive.current||version!==generation.current)return;const code=event.value.trim();if(!code||code.length>100){update({error:"El lector envió un código vacío o demasiado largo."});return;}update({lastRead:new Date().toISOString(),error:""});listeners.current.forEach(handler=>handler(code));});
   // Serial permanece leyendo hasta desconectar; no bloquea la interfaz.
   void device.connect().catch(()=>update({connected:false,busy:false,error:"No se pudo abrir el lector."})).finally(()=>update({busy:false}));
  }catch(error){update({connected:false,busy:false,error:error instanceof Error?error.message:"No se pudo conectar el lector."});}
 }
 async function disconnect(){generation.current++;try{if(scanner.current){scanner.current.reconnect=async()=>{};await scanner.current.disconnect();}}catch{}finally{scanner.current=null;setState(s=>({...s,connected:false,busy:false,error:"",lastRead:null}));}}
 const subscribe=useCallback((handler:(code:string)=>void)=>{listeners.current.add(handler);return()=>{listeners.current.delete(handler);};},[]);
 return <ScannerContext.Provider value={{...state,connect,disconnect,subscribe}}>{children}</ScannerContext.Provider>;
}
export function useScanner(){const value=useContext(ScannerContext);if(!value)throw new Error("Falta la conexión del lector.");return value;}
export function ScannerStatus(){const reader=useScanner(),[mode,setMode]=useState<"hid"|"serial"|"keyboard">("hid"),[baud,setBaud]=useState(9600);return <section className={styles.card} style={{marginBottom:20}}><div role="status" aria-live="polite" style={{display:"flex",alignItems:"center",gap:9,color:reader.connected?"#137843":"#b42342",fontWeight:700}}><span aria-hidden="true" style={{width:11,height:11,borderRadius:"50%",background:reader.connected?"#16a34a":"#dc3545"}}/>{reader.connected?`Lector conectado: ${reader.name}`:"Sin lector conectado verificable"}</div><p>{reader.connected?(reader.lastRead?`Última lectura: ${new Date(reader.lastRead).toLocaleTimeString("es-PE")}`:"Conexión activa. Aún no se ha recibido una lectura."):"Conecta y autoriza un lector compatible para verificar su conexión."}</p><div className={`${styles.actions} ${styles.scannerControls}`}><label>Tipo de conexión<select value={reader.connected?reader.mode:mode} disabled={reader.connected||reader.busy} onChange={e=>setMode(e.target.value as typeof mode)}><option value="hid">USB · HID POS</option><option value="serial">USB · Serial</option><option value="keyboard">Lector en modo teclado</option></select></label>{(reader.connected?reader.mode:mode)==="serial"&&<label>Velocidad indicada en el manual<select value={reader.connected?(reader.baudRate??baud):baud} disabled={reader.connected||reader.busy} onChange={e=>setBaud(Number(e.target.value))}>{[9600,19200,38400,57600,115200].map(v=><option key={v}>{v}</option>)}</select></label>}{mode!=="keyboard"&&!reader.connected&&<button disabled={!reader.ready||reader.busy} className={styles.primary} onClick={()=>reader.connect(mode,baud)}>{reader.busy?"Esperando autorización…":"Conectar lector"}</button>}{(reader.connected||reader.busy)&&<button className={styles.secondary} onClick={reader.disconnect}>{reader.connected?"Desconectar":"Cancelar"}</button>}</div>{mode==="keyboard"&&<p>Coloca el cursor en el campo de código y escanea. Este modo puede leer códigos, pero el navegador no permite verificar si el cable está conectado; el indicador seguirá sin conexión verificable.</p>}{reader.error&&<p className={styles.error} role="alert">{reader.error}</p>}</section>;}
