declare module "@point-of-sale/webhid-barcode-scanner" {
 export type DeviceInfo={productName?:string;vendorId?:number;productId?:number};
 export type Barcode={value:string;symbology?:string};
 export default class Scanner {
  constructor(options?:Record<string,unknown>);
  connect():Promise<void>;reconnect(device?:DeviceInfo):Promise<void>;disconnect():Promise<void>;
  addEventListener(event:"connected",listener:(device:DeviceInfo)=>void):void;
  addEventListener(event:"barcode",listener:(barcode:Barcode)=>void):void;
  addEventListener(event:"disconnected"|"unsupported",listener:()=>void):void;
 }
}
declare module "@point-of-sale/webserial-barcode-scanner" {
 import Scanner from "@point-of-sale/webhid-barcode-scanner";
 export default Scanner;
}
