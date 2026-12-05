"use client";
import Users from "./Users";
import Profile from "./Profile";
import Production from "./Production";
import Cutting from "./Cutting";
import Materials from "./Materials";
import Purchasing from "./Purchasing";
import Orders from "./Orders";
import Sales from "./Sales";
import Scanner from "./Scanner";
import Customers from "./Customers";
import Prices from "./Prices";
export default function Workspace({module}:{module:string}) {
  const screens:Record<string,React.ComponentType>={usuarios:Users,perfil:Profile,produccion:Production,corte:Cutting,telas:Materials,compras:Purchasing,pedidos:Orders,caja:Sales,escaner:Scanner,clientes:Customers,precios:Prices};
  const Screen=screens[module];return Screen?<Screen/>:<h1>Módulo no encontrado</h1>;
}
