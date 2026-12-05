export type HelpGuide = {
  path: string;
  module: string;
  title: string;
  permission: string;
  extraPermission?: string;
  keywords?: string;
  steps: string[];
};

export const HELP_GUIDES: HelpGuide[] = [
  {
    path: "/admin", module: "Resumen", title: "Leer el resumen del negocio", permission: "",
    steps: [
      "Revisa las tarjetas superiores para ver las ventas, los pedidos pendientes y las unidades en almacén que tu cuenta puede consultar.",
      "Abre el módulo correspondiente desde el menú lateral para ver el detalle de una operación.",
    ],
  },
  {
    path: "/admin/inventario", module: "Inventario", title: "Consultar los movimientos de stock",
    permission: "inventory:read", keywords: "entradas salidas historial almacén",
    steps: [
      "En Inventario, abre Movimientos. Para ver solo una variante, abre su ficha y elige Ver movimientos.",
      "Filtra por tipo de movimiento y fecha según lo que quieras revisar.",
      "Cantidad indica cuánto entró o salió. Stock resultante indica cuánto quedó después.",
    ],
  },
  {
    path: "/admin/inventario", module: "Inventario", title: "Ajustar el stock de una variante",
    permission: "inventory:read", extraPermission: "inventory:write", keywords: "conteo físico unidades prendas existencias",
    steps: [
      "En Inventario, ubica la prenda con la talla y el color correctos y pulsa el lápiz de Ajustar stock.",
      "Escribe la cantidad total que debe quedar en almacén y el motivo del cambio.",
      "Guarda el ajuste. La diferencia queda registrada en Movimientos.",
    ],
  },
  {
    path: "/admin/caja", module: "Ventas", title: "Registrar una venta de mostrador",
    permission: "sales:write", extraPermission: "orders:write", keywords: "caja cobro pago punto de venta",
    steps: [
      "Busca el producto, elige la talla y el color y agrega las unidades a la venta.",
      "Revisa el total y el método de pago antes de confirmar.",
      "Después de recibir el pago, pulsa Confirmar cobro. La confirmación descuenta el stock.",
    ],
  },
  {
    path: "/admin/pedidos", module: "Pedidos", title: "Encontrar un pedido y revisar su estado",
    permission: "orders:read",
    steps: [
      "Usa el buscador de Pedidos para localizar la operación por código, cliente o producto.",
      "Filtra por estado si hace falta y abre el detalle para consultar el pago y los productos.",
    ],
  },
  {
    path: "/admin/produccion", module: "Producción", title: "Revisar el avance de una confección",
    permission: "production:read", keywords: "lote proceso etapa",
    steps: [
      "En Confecciones, abre el detalle del lote que quieres revisar.",
      "En Proceso de confección, revisa la etapa actual, las unidades del lote y las operaciones registradas.",
    ],
  },
  {
    path: "/admin/compras", module: "Proveedores y compras", title: "Registrar una compra y recibir la tela",
    permission: "purchasing:read", extraPermission: "purchasing:write", keywords: "cotización proveedor recepción",
    steps: [
      "En Cotizaciones y compras, identifica la cotización abierta que vas a usar.",
      "Pulsa Registrar compra para registrar la adquisición.",
      "Cuando llegue el material, usa Recibir tela en la compra. La compra y la recepción se registran por separado.",
    ],
  },
  {
    path: "/admin/telas", module: "Telas y rollos", title: "Encontrar un rollo y revisar su disponibilidad",
    permission: "production:read", keywords: "material metros stock tela",
    steps: [
      "Busca el rollo por su código, tela o color en Telas y rollos.",
      "Usa el filtro de disponibilidad y revisa los metros registrados antes de elegir un rollo.",
    ],
  },
  {
    path: "/admin/corte", module: "Corte y mermas", title: "Registrar el consumo de tela de un corte",
    permission: "production:write", keywords: "merma retazo pérdida",
    steps: [
      "En Registrar corte, selecciona el lote de confección y el rollo de tela.",
      "Registra por separado los metros netos, la merma descartada y el retazo recuperable.",
      "Revisa las cantidades antes de guardar.",
    ],
  },
  {
    path: "/admin/escaner", module: "Escáner", title: "Identificar una prenda o lote por su código",
    permission: "inventory:read", keywords: "cámara código de barras sku",
    steps: [
      "En Método de lectura, elige un escáner. También puedes escribir el código en Consulta manual.",
      "Si usas un celular, actívalo como cámara web, actualiza la lista y selecciónalo antes de pulsar Abrir cámara.",
      "Consulta el resultado para identificar la prenda o el lote de producción asociado.",
    ],
  },
  {
    path: "/admin/etiquetas", module: "Impresión de etiquetas", title: "Imprimir etiquetas de código de barras",
    permission: "catalog:write", keywords: "sku impresión código",
    steps: [
      "Busca el producto por nombre o SKU.",
      "Elige las variantes y revisa cuántas etiquetas vas a imprimir.",
      "Pulsa Imprimir etiquetas y revisa la vista previa de tu impresora.",
    ],
  },
  {
    path: "/admin/productos", module: "Productos", title: "Encontrar y editar un producto",
    permission: "catalog:write", keywords: "prenda catálogo sku",
    steps: [
      "En Productos, busca por nombre o SKU.",
      "Abre la ficha de la prenda o pulsa Editar para revisar sus datos y variantes.",
      "Para agregar una prenda al catálogo, usa Nuevo producto.",
    ],
  },
  {
    path: "/admin/categorias", module: "Categorías", title: "Agregar o modificar una categoría",
    permission: "catalog:write",
    steps: [
      "En Categorías, escribe el nombre para agregar una categoría.",
      "Para modificar una existente, selecciónala con Editar y pulsa Guardar cambios.",
    ],
  },
  {
    path: "/admin/clientes", module: "Clientes", title: "Buscar y abrir la ficha de un cliente",
    permission: "reports:read",
    steps: [
      "En Clientes, busca por nombre, correo o segmento.",
      "Usa Ver cliente en la fila correspondiente para abrir su ficha.",
    ],
  },
  {
    path: "/admin/precios", module: "Precios", title: "Actualizar el precio de una variante",
    permission: "pricing:write", keywords: "soles tarifa",
    steps: [
      "En Precios de venta, selecciona la variante exacta de la prenda.",
      "Ingresa el nuevo precio en soles y publícalo cuando hayas comprobado el importe.",
    ],
  },
  {
    path: "/admin/usuarios", module: "Usuarios y auditoría", title: "Consultar el registro de auditoría",
    permission: "users:read", extraPermission: "audit:read", keywords: "actividad historial registro",
    steps: [
      "En Usuarios y auditoría, abre la pestaña Auditoría. Desde el perfil del dueño también puedes llegar con su acceso rápido.",
      "Busca por usuario, acción o detalle, o filtra por fecha y tipo de acción.",
    ],
  },
  {
    path: "/admin/perfil", module: "Mi perfil", title: "Cambiar mi avatar",
    permission: "", keywords: "imagen foto cuenta",
    steps: [
      "En Mi perfil, abre Cambiar avatar y selecciona una imagen.",
      "Pulsa Guardar avatar para aplicarla a tu cuenta.",
    ],
  },
];

export function isGuideForPage(guide: HelpGuide, pathname: string) {
  return pathname === guide.path ||
    (guide.path !== "/admin" && pathname.startsWith(guide.path + "/"));
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es").trim();
}

export function searchHelpGuides(guides: HelpGuide[], query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return guides.filter(guide => {
    const text = normalize([guide.title, guide.module, guide.keywords, ...guide.steps].join(" "));
    return terms.every(term => text.includes(term));
  });
}
